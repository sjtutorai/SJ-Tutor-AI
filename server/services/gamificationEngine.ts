import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  AdminAuditEntry,
  AchievementDefinition,
  buildMissionsForStudent,
  calculateLevelProgress,
  COSMETIC_CATALOG,
  CosmeticCategory,
  DEFAULT_REWARD_CONFIG,
  ExamMockRecord,
  GamificationActivityType,
  GamificationLeaderboardEntry,
  GamificationProfileState,
  GamificationTransaction,
  getLocalDateKey,
  getLocalWeekKey,
  INITIAL_ACHIEVEMENTS,
  MissionProgressItem,
  parseStudentClassNumber,
  RewardRuleConfig,
  StudentClassNumber,
  SubjectPerformanceStats,
  UnlockedAchievementRecord,
} from '../../shared/gamificationConfig.js';
import {
  EXCLUSIVE_AVATAR_VARIANTS,
  getRewardXpCost,
  getStoreRewardById,
  isRewardCurrentlyAvailable,
  RewardPaymentMethod,
  RewardRedemptionRecord,
  RewardSlot,
  STORE_REWARDS_CATALOG,
  StudentInventoryItem,
} from '../../shared/rewardsCatalog.js';

const SIGNING_SECRET =
  (process.env.GAMIFICATION_SIGNING_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const STORE_DIR = path.resolve(os.tmpdir(), 'sjtutor-gamification');
const STORE_FILE = path.resolve(STORE_DIR, 'state.json');

export interface FraudAlertRecord {
  id: string;
  uid: string;
  displayName: string;
  activityType: string;
  reason: string;
  createdAt: number;
}

interface PersistedEngineState {
  config: RewardRuleConfig;
  customAchievements: AchievementDefinition[];
  profiles: Record<string, GamificationProfileState>;
  transactions: Record<string, GamificationTransaction[]>;
  processedKeys: Record<string, { uid: string; txId: string; processedAt: number }>;
  fingerprints: Record<string, number>;
  auditLogs: AdminAuditEntry[];
  fraudAlerts: FraudAlertRecord[];
}

export interface LearningEventPayload {
  uid: string;
  displayName?: string;
  grade?: string;
  board?: string;
  activityType: GamificationActivityType;
  idempotencyKey: string;
  subject?: string;
  chapter?: string;
  dateKey?: string;
  weekKey?: string;
  // Verified quiz / practice metrics
  totalQuestions?: number;
  answeredQuestions?: number;
  correctAnswers?: number;
  durationSeconds?: number;
  weakTopics?: string[];
  isTimedMock?: boolean;
  // Verified tutor / revision / goal metrics
  meaningfulTurns?: number;
  knowledgeCheckPassed?: boolean;
  recalledCards?: number;
  goalId?: string;
  goalTitle?: string;
  streakDays?: number;
  existingSnapshot?: Partial<GamificationProfileState>;
}

export interface LearningEventResult {
  success: boolean;
  duplicate?: boolean;
  antiFarmBlocked?: boolean;
  message: string;
  xpAwarded: number;
  coinsAwarded: number;
  leveledUp: boolean;
  previousLevel: number;
  newLevel: number;
  newRank: string;
  unlockedAchievements: UnlockedAchievementRecord[];
  completedMissions: MissionProgressItem[];
  transaction?: GamificationTransaction;
  profile: GamificationProfileState;
  doubleXpApplied?: boolean;
}

export interface RewardRedemptionResult {
  success: boolean;
  duplicate?: boolean;
  message: string;
  profile: GamificationProfileState;
  redemption?: RewardRedemptionRecord;
  inventoryItem?: StudentInventoryItem;
  transaction?: GamificationTransaction;
  mysteryOutcome?: {
    title: string;
    detail: string;
    bonusCoins?: number;
    doubleXpHours?: number;
  };
}

function sanitizeShortText(value: unknown, maxLen = 80, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen) || fallback;
}

function createPrivacySafeDisplayName(rawName?: string): string {
  const cleaned = sanitizeShortText(rawName, 40, 'Scholar');
  // Strip any accidental email addresses or phone numbers before leaderboard display
  if (cleaned.includes('@')) {
    const localPart = cleaned.split('@')[0].replace(/[^a-zA-Z0-9 ]/g, ' ').trim();
    return localPart ? `${localPart.slice(0, 18)}` : 'Scholar';
  }
  const withoutDigits = cleaned.replace(/\+?\d[\d\s-]{6,}/g, '').trim();
  return withoutDigits || 'Scholar';
}

function signReceipt(payload: {
  id: string;
  uid: string;
  activityType: string;
  xpDelta: number;
  coinsDelta: number;
  createdAt: number;
}): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(
      `${payload.id}|${payload.uid}|${payload.activityType}|${payload.xpDelta}|${payload.coinsDelta}|${payload.createdAt}`
    )
    .digest('hex')
    .slice(0, 32);
}

class GamificationEngine {
  private state: PersistedEngineState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): PersistedEngineState {
    const empty: PersistedEngineState = {
      config: { ...DEFAULT_REWARD_CONFIG },
      customAchievements: [],
      profiles: {},
      transactions: {},
      processedKeys: {},
      fingerprints: {},
      auditLogs: [],
      fraudAlerts: [],
    };
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          ...empty,
          ...parsed,
          config: { ...DEFAULT_REWARD_CONFIG, ...(parsed.config || {}) },
        };
      }
    } catch {
      // Fall back to fresh in-memory store
    }
    return empty;
  }

  private saveState(): void {
    try {
      if (!fs.existsSync(STORE_DIR)) {
        fs.mkdirSync(STORE_DIR, { recursive: true });
      }
      const tempFile = `${STORE_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(this.state), 'utf-8');
      fs.renameSync(tempFile, STORE_FILE);
    } catch {
      // Non-fatal in read-only serverless runtimes; state stays in memory & Firestore
    }
  }

  public getConfig(): RewardRuleConfig {
    return { ...this.state.config };
  }

  public getAllAchievementDefs(): AchievementDefinition[] {
    return [...INITIAL_ACHIEVEMENTS, ...this.state.customAchievements];
  }

  public ensureProfile(
    uid: string,
    opts?: {
      displayName?: string;
      grade?: string;
      board?: string;
      dateKey?: string;
      weekKey?: string;
      existingSnapshot?: Partial<GamificationProfileState>;
    }
  ): GamificationProfileState {
    const dateKey = sanitizeShortText(opts?.dateKey, 16) || getLocalDateKey();
    const weekKey = sanitizeShortText(opts?.weekKey, 16) || getLocalWeekKey();
    const classNumber: StudentClassNumber = opts?.grade
      ? parseStudentClassNumber(opts.grade)
      : this.state.profiles[uid]?.classNumber ||
        opts?.existingSnapshot?.classNumber ||
        10;
    const board = sanitizeShortText(opts?.board, 48) || this.state.profiles[uid]?.board || opts?.existingSnapshot?.board || 'CBSE';
    const displayName = createPrivacySafeDisplayName(
      opts?.displayName || this.state.profiles[uid]?.displayName || opts?.existingSnapshot?.displayName
    );

    let profile = this.state.profiles[uid];
    if (!profile) {
      const snap = opts?.existingSnapshot;
      const initialAvailableXp = Math.max(0, Math.floor(Number(snap?.totalXP || 0)));
      const initialXpSpent = Math.max(0, Math.floor(Number(snap?.totalXpSpent || 0)));
      const initialXpEarned = Math.max(
        initialAvailableXp + initialXpSpent,
        Math.floor(Number(snap?.totalXpEarned || 0))
      );
      const initialAvailableCoins = Math.max(0, Math.floor(Number(snap?.availableCoins || 0)));
      const initialCoinsRedeemed = Math.max(0, Math.floor(Number(snap?.totalCoinsRedeemed || 0)));
      const initialCoinsEarned = Math.max(
        initialAvailableCoins + initialCoinsRedeemed,
        Math.floor(Number(snap?.totalCoinsEarned || 0))
      );
      const levelInfo = calculateLevelProgress(initialXpEarned);
      profile = {
        uid,
        displayName,
        classNumber,
        board,
        totalXP: Math.max(0, initialXpEarned - initialXpSpent),
        totalXpEarned: initialXpEarned,
        totalXpSpent: initialXpSpent,
        availableCoins: Math.max(0, initialCoinsEarned - initialCoinsRedeemed),
        totalCoinsEarned: initialCoinsEarned,
        totalCoinsRedeemed: initialCoinsRedeemed,
        currentLevel: levelInfo.level,
        currentRank: levelInfo.rank,
        currentStreak: Math.max(0, Math.floor(Number(snap?.currentStreak || 0))),
        longestStreak: Math.max(0, Math.floor(Number(snap?.longestStreak || 0))),
        lastStudyDate: sanitizeShortText(snap?.lastStudyDate, 16),
        totalGamesPlayed: Math.max(0, Math.floor(Number(snap?.totalGamesPlayed || 0))),
        totalQuizzesCompleted: Math.max(0, Math.floor(Number(snap?.totalQuizzesCompleted || 0))),
        totalChaptersCompleted: Math.max(0, Math.floor(Number(snap?.totalChaptersCompleted || 0))),
        totalTutorSessions: Math.max(0, Math.floor(Number(snap?.totalTutorSessions || 0))),
        totalRevisionsCompleted: Math.max(0, Math.floor(Number(snap?.totalRevisionsCompleted || 0))),
        totalMathQuestionsSolved: Math.max(0, Math.floor(Number(snap?.totalMathQuestionsSolved || 0))),
        totalScienceQuizzesCompleted: Math.max(0, Math.floor(Number(snap?.totalScienceQuizzesCompleted || 0))),
        totalPracticeQuestionsSolved: Math.max(0, Math.floor(Number(snap?.totalPracticeQuestionsSolved || 0))),
        totalStudyGoalsCompleted: Math.max(0, Math.floor(Number(snap?.totalStudyGoalsCompleted || 0))),
        leaderboardOptOut: Boolean(snap?.leaderboardOptOut || snap?.isDemoAccount),
        isDemoAccount: Boolean(snap?.isDemoAccount),
        equippedCosmetics: snap?.equippedCosmetics || {},
        ownedCosmetics: Array.isArray(snap?.ownedCosmetics) ? snap.ownedCosmetics : [],
        equippedRewards: snap?.equippedRewards ? { ...snap.equippedRewards } : {},
        selectedAvatarVariant: sanitizeShortText(snap?.selectedAvatarVariant, 64) || undefined,
        inventory: Array.isArray(snap?.inventory) ? snap.inventory.slice(0, 100) : [],
        redemptions: Array.isArray(snap?.redemptions) ? snap.redemptions.slice(0, 150) : [],
        activeDoubleXpUntil:
          typeof snap?.activeDoubleXpUntil === 'number' && Number.isFinite(snap.activeDoubleXpUntil)
            ? snap.activeDoubleXpUntil
            : 0,
        achievements: Array.isArray(snap?.achievements) ? snap.achievements : [],
        missions: buildMissionsForStudent(classNumber, dateKey, weekKey, this.state.config),
        completedAiTasks: snap?.completedAiTasks && typeof snap.completedAiTasks === 'object' ? { ...snap.completedAiTasks } : {},
        subjectStats: snap?.subjectStats || {},
        examMockHistory: Array.isArray(snap?.examMockHistory) ? snap.examMockHistory.slice(0, 30) : [],
        updatedAt: Date.now(),
      };
      if (Array.isArray(snap?.missions) && snap.missions.length > 0) {
        const snapById = new Map(snap.missions.map((m) => [m.id, m]));
        profile.missions = profile.missions.map((fresh) => {
          const prev = snapById.get(fresh.id);
          if (prev && prev.periodKey === fresh.periodKey) {
            return {
              ...fresh,
              currentCount: Math.max(fresh.currentCount, Number(prev.currentCount || 0)),
              completed: Boolean(fresh.completed || prev.completed),
              rewardClaimed: Boolean(fresh.rewardClaimed || prev.rewardClaimed),
            };
          }
          return fresh;
        });
      }
      this.state.profiles[uid] = profile;
    } else {
      // Backfill monotonic wallet & XP counters on existing profiles
      if (typeof profile.totalXpSpent !== 'number') {
        profile.totalXpSpent = (profile.redemptions || []).reduce(
          (sum, r) => sum + Math.max(0, Number(r?.xpSpent || 0)),
          0
        );
      }
      if (typeof profile.totalXpEarned !== 'number') {
        profile.totalXpEarned = Math.max(
          profile.totalXP + profile.totalXpSpent,
          profile.totalXP
        );
      }
      if (typeof profile.totalCoinsRedeemed !== 'number') {
        profile.totalCoinsRedeemed = (profile.redemptions || []).reduce(
          (sum, r) => sum + Math.max(0, Number(r?.coinsSpent || 0)),
          0
        );
      }
      if (typeof profile.totalCoinsEarned !== 'number') {
        profile.totalCoinsEarned = Math.max(
          profile.availableCoins + profile.totalCoinsRedeemed,
          profile.availableCoins
        );
      }
      if (!profile.equippedRewards) profile.equippedRewards = {};
      if (!Array.isArray(profile.inventory)) profile.inventory = [];
      if (!Array.isArray(profile.redemptions)) profile.redemptions = [];

      // Keep class/board/name synchronized with student's current onboarding profile
      if (opts?.displayName) profile.displayName = displayName;
      if (opts?.grade) profile.classNumber = classNumber;
      if (opts?.board) profile.board = board;
      // Hydrate from Firestore snapshot whenever Firestore has newer or higher cross-device progress
      if (opts?.existingSnapshot) {
        const snap = opts.existingSnapshot;
        // Reconcile XP using monotonic earned & spent totals so XP redemptions NEVER revert!
        const snapAvailableXp =
          typeof snap.totalXP === 'number' ? Math.max(0, Math.floor(snap.totalXP)) : 0;
        const snapXpSpent =
          typeof snap.totalXpSpent === 'number' ? Math.max(0, Math.floor(snap.totalXpSpent)) : 0;
        const snapXpEarned = Math.max(
          typeof snap.totalXpEarned === 'number' ? Math.floor(snap.totalXpEarned) : 0,
          snapAvailableXp + snapXpSpent
        );
        const mergedXpEarned = Math.max(profile.totalXpEarned || 0, snapXpEarned);
        const mergedXpSpent = Math.max(profile.totalXpSpent || 0, snapXpSpent);
        profile.totalXpEarned = mergedXpEarned;
        profile.totalXpSpent = mergedXpSpent;
        profile.totalXP = Math.max(0, mergedXpEarned - mergedXpSpent);
        const lvl = calculateLevelProgress(mergedXpEarned);
        profile.currentLevel = lvl.level;
        profile.currentRank = lvl.rank;

        // Reconcile coins using monotonic earned & redeemed totals so redemptions NEVER revert!
        const snapAvailable =
          typeof snap.availableCoins === 'number' ? Math.max(0, Math.floor(snap.availableCoins)) : 0;
        const snapRedeemed =
          typeof snap.totalCoinsRedeemed === 'number'
            ? Math.max(0, Math.floor(snap.totalCoinsRedeemed))
            : 0;
        const snapEarned = Math.max(
          typeof snap.totalCoinsEarned === 'number' ? Math.floor(snap.totalCoinsEarned) : 0,
          snapAvailable + snapRedeemed
        );
        const mergedEarned = Math.max(profile.totalCoinsEarned || 0, snapEarned);
        const mergedRedeemed = Math.max(profile.totalCoinsRedeemed || 0, snapRedeemed);
        profile.totalCoinsEarned = mergedEarned;
        profile.totalCoinsRedeemed = mergedRedeemed;
        profile.availableCoins = Math.max(0, mergedEarned - mergedRedeemed);

        if (typeof snap.activeDoubleXpUntil === 'number' && snap.activeDoubleXpUntil > (profile.activeDoubleXpUntil || 0)) {
          profile.activeDoubleXpUntil = snap.activeDoubleXpUntil;
        }
        if (Array.isArray(snap.inventory) && snap.inventory.length > 0) {
          const byId = new Map((profile.inventory || []).map((it) => [it.id, it]));
          for (const item of snap.inventory) {
            if (!item?.id) continue;
            const cur = byId.get(item.id);
            if (!cur) {
              byId.set(item.id, item);
            } else if ((item.acquiredAt || 0) >= (cur.acquiredAt || 0)) {
              byId.set(item.id, {
                ...cur,
                ...item,
                usesRemaining:
                  typeof item.usesRemaining === 'number' && typeof cur.usesRemaining === 'number'
                    ? Math.min(item.usesRemaining, cur.usesRemaining)
                    : item.usesRemaining ?? cur.usesRemaining,
              });
            }
          }
          profile.inventory = Array.from(byId.values());
        }
        if (Array.isArray(snap.redemptions) && snap.redemptions.length > 0) {
          const byId = new Map((profile.redemptions || []).map((r) => [r.id, r]));
          for (const rec of snap.redemptions) {
            if (rec?.id && !byId.has(rec.id)) {
              byId.set(rec.id, rec);
            }
          }
          profile.redemptions = Array.from(byId.values())
            .sort((a, b) => b.redeemedAt - a.redeemedAt)
            .slice(0, 150);
        }
        if (snap.equippedRewards && Object.keys(snap.equippedRewards).length > 0) {
          profile.equippedRewards = { ...snap.equippedRewards, ...profile.equippedRewards };
        }
        if (snap.selectedAvatarVariant && !profile.selectedAvatarVariant) {
          profile.selectedAvatarVariant = sanitizeShortText(snap.selectedAvatarVariant, 64);
        }
        if (typeof snap.totalStudyGoalsCompleted === 'number') {
          profile.totalStudyGoalsCompleted = Math.max(profile.totalStudyGoalsCompleted, Math.floor(snap.totalStudyGoalsCompleted));
        }
        if (typeof snap.totalQuizzesCompleted === 'number') {
          profile.totalQuizzesCompleted = Math.max(profile.totalQuizzesCompleted, Math.floor(snap.totalQuizzesCompleted));
        }
        if (typeof snap.totalChaptersCompleted === 'number') {
          profile.totalChaptersCompleted = Math.max(profile.totalChaptersCompleted, Math.floor(snap.totalChaptersCompleted));
        }
        if (typeof snap.totalTutorSessions === 'number') {
          profile.totalTutorSessions = Math.max(profile.totalTutorSessions, Math.floor(snap.totalTutorSessions));
        }
        if (typeof snap.totalRevisionsCompleted === 'number') {
          profile.totalRevisionsCompleted = Math.max(profile.totalRevisionsCompleted, Math.floor(snap.totalRevisionsCompleted));
        }
        if (Array.isArray(snap.achievements) && snap.achievements.length > profile.achievements.length) {
          const existingIds = new Set(profile.achievements.map((a) => a.achievementId));
          for (const a of snap.achievements) {
            if (a?.achievementId && !existingIds.has(a.achievementId)) {
              profile.achievements.push(a);
            }
          }
        }
        if (Array.isArray(snap.ownedCosmetics)) {
          const ownedSet = new Set([...profile.ownedCosmetics, ...snap.ownedCosmetics]);
          profile.ownedCosmetics = Array.from(ownedSet);
        }
        if (snap.equippedCosmetics) {
          profile.equippedCosmetics = { ...snap.equippedCosmetics, ...profile.equippedCosmetics };
        }
        if (snap.completedAiTasks && typeof snap.completedAiTasks === 'object') {
          const mergedAi: Record<string, string[]> = { ...(profile.completedAiTasks || {}) };
          for (const [k, list] of Object.entries(snap.completedAiTasks)) {
            if (Array.isArray(list)) {
              mergedAi[k] = Array.from(new Set([...(mergedAi[k] || []), ...list]));
            }
          }
          profile.completedAiTasks = mergedAi;
        }
        if (Array.isArray(snap.missions) && snap.missions.length > 0) {
          const snapById = new Map(snap.missions.map((m) => [m.id, m]));
          profile.missions = (profile.missions || []).map((cur) => {
            const prev = snapById.get(cur.id);
            if (prev && prev.periodKey === cur.periodKey) {
              return {
                ...cur,
                currentCount: Math.max(cur.currentCount, Number(prev.currentCount || 0)),
                completed: Boolean(cur.completed || prev.completed),
                rewardClaimed: Boolean(cur.rewardClaimed || prev.rewardClaimed),
              };
            }
            return cur;
          });
        }
      }
    }

    // Refresh daily/weekly missions cleanly if day/week/class changed
    this.syncMissionsWindow(profile, dateKey, weekKey);
    return profile;
  }

  private syncMissionsWindow(
    profile: GamificationProfileState,
    dateKey: string,
    weekKey: string
  ): void {
    const expected = buildMissionsForStudent(profile.classNumber, dateKey, weekKey, this.state.config);
    const existingById = new Map((profile.missions || []).map((m) => [m.id, m]));
    profile.missions = expected.map((fresh) => {
      const prev = existingById.get(fresh.id);
      if (prev && prev.periodKey === fresh.periodKey && prev.classNumber === fresh.classNumber) {
        return {
          ...fresh,
          currentCount: prev.currentCount,
          completed: prev.completed,
          rewardClaimed: prev.rewardClaimed,
        };
      }
      return fresh;
    });
  }

  private recordFraudAlert(uid: string, displayName: string, activityType: string, reason: string): void {
    this.state.fraudAlerts.unshift({
      id: `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uid,
      displayName,
      activityType,
      reason,
      createdAt: Date.now(),
    });
    this.state.fraudAlerts = this.state.fraudAlerts.slice(0, 100);
  }

  private recordTransaction(tx: GamificationTransaction): void {
    const list = this.state.transactions[tx.uid] || [];
    list.unshift(tx);
    this.state.transactions[tx.uid] = list.slice(0, 150);
  }

  public getTransactions(uid: string, limitCount = 40): GamificationTransaction[] {
    return (this.state.transactions[uid] || []).slice(0, limitCount);
  }

  public processLearningEvent(payload: LearningEventPayload): LearningEventResult {
    const uid = sanitizeShortText(payload.uid, 128);
    const idempotencyKey = sanitizeShortText(payload.idempotencyKey, 160);
    if (!uid || !idempotencyKey) {
      throw new Error('Valid user identity and idempotencyKey are required.');
    }

    const dateKey = sanitizeShortText(payload.dateKey, 16) || getLocalDateKey();
    const weekKey = sanitizeShortText(payload.weekKey, 16) || getLocalWeekKey();
    const profile = this.ensureProfile(uid, {
      displayName: payload.displayName,
      grade: payload.grade,
      board: payload.board,
      dateKey,
      weekKey,
      existingSnapshot: payload.existingSnapshot,
    });

    const previousLevel = profile.currentLevel;

    // 1. Strict idempotency check (blocks replay & duplicate submits)
    const compositeKey = `${uid}::${idempotencyKey}`;
    if (this.state.processedKeys[compositeKey]) {
      return {
        success: true,
        duplicate: true,
        message: 'Activity reward already recorded.',
        xpAwarded: 0,
        coinsAwarded: 0,
        leveledUp: false,
        previousLevel,
        newLevel: profile.currentLevel,
        newRank: profile.currentRank,
        unlockedAchievements: [],
        completedMissions: [],
        profile,
      };
    }

    const subject = sanitizeShortText(payload.subject, 60, 'General');
    const chapter = sanitizeShortText(payload.chapter, 100, 'Core Study');
    const now = Date.now();

    // 2. Anti-farming cooldown & repeated identical-activity protection
    const fpKey = `${uid}::${payload.activityType}::${subject.toLowerCase()}::${chapter.toLowerCase()}::${sanitizeShortText(payload.goalId || idempotencyKey, 60)}`;
    const lastFpAt = this.state.fingerprints[fpKey] || 0;
    const minCooldownMs =
      payload.activityType === 'quiz_complete'
        ? 45_000
        : payload.activityType === 'tutor_session'
        ? 90_000
        : payload.activityType === 'chapter_complete'
        ? 120_000
        : payload.activityType === 'study_goal'
        ? 60_000
        : 45_000;

    if (now - lastFpAt < minCooldownMs) {
      this.recordFraudAlert(
        uid,
        profile.displayName,
        payload.activityType,
        `Repeated identical ${payload.activityType} submission within ${Math.round(minCooldownMs / 1000)}s cooldown (${subject} / ${chapter}).`
      );
      this.saveState();
      return {
        success: true,
        antiFarmBlocked: true,
        message: 'You already earned XP for this exact activity moments ago. Try a new chapter or challenge!',
        xpAwarded: 0,
        coinsAwarded: 0,
        leveledUp: false,
        previousLevel,
        newLevel: profile.currentLevel,
        newRank: profile.currentRank,
        unlockedAchievements: [],
        completedMissions: [],
        profile,
      };
    }

    // 3. Enforce Quiz-Completion-Only XP & Coins policy
    if (payload.activityType !== 'quiz_complete') {
      return {
        success: true,
        antiFarmBlocked: true,
        message: 'Complete any quiz to earn XP and Coins.',
        xpAwarded: 0,
        coinsAwarded: 0,
        leveledUp: false,
        previousLevel,
        newLevel: profile.currentLevel,
        newRank: profile.currentRank,
        unlockedAchievements: [],
        completedMissions: [],
        profile,
      };
    }

    const cfg = this.state.config;
    const totalQ = Math.min(50, Math.max(1, Math.floor(Number(payload.totalQuestions || 0))));
    const answeredQ =
      payload.answeredQuestions !== undefined
        ? Math.min(totalQ, Math.max(0, Math.floor(Number(payload.answeredQuestions))))
        : totalQ;
    const correctQ = Math.min(totalQ, Math.max(0, Math.floor(Number(payload.correctAnswers || 0))));
    const durationSec = Math.max(1, Math.floor(Number(payload.durationSeconds || 10)));

    if (totalQ < 1 || answeredQ < totalQ) {
      return {
        success: true,
        antiFarmBlocked: true,
        message: `Answer all ${totalQ} quiz questions to earn XP and Coins.`,
        xpAwarded: 0,
        coinsAwarded: 0,
        leveledUp: false,
        previousLevel,
        newLevel: profile.currentLevel,
        newRank: profile.currentRank,
        unlockedAchievements: [],
        completedMissions: [],
        profile,
      };
    }

    const quizAccuracyPercent: number | null = Math.round((correctQ / totalQ) * 100);
    const verifiedQuestionCount = totalQ;

    let xpAwarded = cfg.quizCompleteXp;
    let coinsAwarded = cfg.quizCompleteCoins;

    if (quizAccuracyPercent === 100 && totalQ >= 3) {
      xpAwarded += cfg.quizAccuracy100BonusXp;
      coinsAwarded += cfg.quizAccuracy100BonusCoins;
    } else if (quizAccuracyPercent >= 80 && totalQ >= 3) {
      xpAwarded += cfg.quizAccuracy80BonusXp;
      coinsAwarded += cfg.quizAccuracy80BonusCoins;
    }

    const doubleXpApplied = Boolean(profile.activeDoubleXpUntil && profile.activeDoubleXpUntil > now);
    if (doubleXpApplied) {
      xpAwarded = xpAwarded * 2;
    }

    const activityTitle = `${subject} Quiz (${correctQ}/${totalQ} · ${quizAccuracyPercent}%${doubleXpApplied ? ' · 2× XP' : ''})`;
    profile.totalQuizzesCompleted += 1;
    profile.totalGamesPlayed += 1;
    profile.totalPracticeQuestionsSolved += totalQ;

    const subLower = subject.toLowerCase();
    if (subLower.includes('math') || subLower.includes('algebra') || subLower.includes('calc') || subLower.includes('geom')) {
      profile.totalMathQuestionsSolved += totalQ;
    }
    if (subLower.includes('science') || subLower.includes('phys') || subLower.includes('chem') || subLower.includes('bio')) {
      profile.totalScienceQuizzesCompleted += 1;
    }

    // Mark any linked AI Daily Quiz Task as completed when the quiz finishes
    const cleanGoalId = sanitizeShortText(payload.goalId, 80);
    if (cleanGoalId) {
      const byDate = profile.completedAiTasks || {};
      const existingList = Array.isArray(byDate[dateKey]) ? byDate[dateKey] : [];
      if (!existingList.includes(cleanGoalId)) {
        byDate[dateKey] = [...existingList, cleanGoalId].slice(-20);
      }
      profile.completedAiTasks = byDate;
    }

    // Update academic subject statistics (kept separate from XP)
    this.updateSubjectPerformance(profile, subject, {
      quizzesDelta: 1,
      questionsDelta: totalQ,
      correctDelta: correctQ,
      weakTopics: Array.isArray(payload.weakTopics) ? payload.weakTopics : [],
    });

    // Record academic mock exam marks separately for Class 10/12 board prep
    if (payload.isTimedMock || profile.classNumber === 10 || profile.classNumber === 12) {
      const mockEntry: ExamMockRecord = {
        id: `mock_${now}_${Math.random().toString(36).slice(2, 6)}`,
        subject,
        chapter,
        classNumber: profile.classNumber,
        board: profile.board,
        score: correctQ,
        totalQuestions: totalQ,
        percentage: quizAccuracyPercent,
        durationSeconds: durationSec,
        completedAt: now,
      };
      profile.examMockHistory = [mockEntry, ...(profile.examMockHistory || [])].slice(0, 30);
    }

    // Update streak tracking if provided
    if (typeof payload.streakDays === 'number' && payload.streakDays > profile.currentStreak) {
      profile.currentStreak = Math.floor(payload.streakDays);
      profile.longestStreak = Math.max(profile.longestStreak, profile.currentStreak);
    }
    if (profile.lastStudyDate !== dateKey) {
      if (profile.currentStreak === 0) profile.currentStreak = 1;
      profile.longestStreak = Math.max(profile.longestStreak, profile.currentStreak);
      profile.lastStudyDate = dateKey;
    }

    // 4. Advance missions & auto-award newly completed missions
    const completedMissions: MissionProgressItem[] = [];
    let missionBonusXp = 0;
    let missionBonusCoins = 0;

    for (const mission of profile.missions) {
      if (mission.completed) continue;
      let delta = 0;
      if (mission.targetType === 'quiz_complete') delta = 1;
      if (
        mission.targetType === 'science_quiz' &&
        (subject.toLowerCase().includes('science') ||
          subject.toLowerCase().includes('phys') ||
          subject.toLowerCase().includes('chem') ||
          subject.toLowerCase().includes('bio'))
      ) {
        delta = 1;
      }
      if (
        mission.targetType === 'math_questions' &&
        verifiedQuestionCount > 0 &&
        (subject.toLowerCase().includes('math') || subject.toLowerCase().includes('algebra'))
      ) {
        delta = verifiedQuestionCount;
      }
      if (mission.targetType === 'practice_questions' && verifiedQuestionCount > 0) {
        delta = verifiedQuestionCount;
      }
      if (
        mission.targetType === 'high_accuracy_quiz' &&
        payload.activityType === 'quiz_complete' &&
        quizAccuracyPercent !== null &&
        quizAccuracyPercent >= 80
      ) {
        delta = 1;
      }

      if (delta > 0) {
        mission.currentCount = Math.min(mission.targetCount, mission.currentCount + delta);
        if (mission.currentCount >= mission.targetCount && !mission.rewardClaimed) {
          mission.completed = true;
          mission.rewardClaimed = true;
          missionBonusXp += mission.xpReward;
          missionBonusCoins += mission.coinReward;
          completedMissions.push({ ...mission });
        }
      }
    }

    // Apply primary + mission rewards first so level-based achievements can evaluate accurately
    profile.totalXP += xpAwarded + missionBonusXp;
    profile.totalXpEarned =
      Math.max(profile.totalXpEarned || 0, profile.totalXP + (profile.totalXpSpent || 0) - (xpAwarded + missionBonusXp)) +
      xpAwarded +
      missionBonusXp;
    profile.availableCoins += coinsAwarded + missionBonusCoins;
    profile.totalCoinsEarned = (profile.totalCoinsEarned || 0) + coinsAwarded + missionBonusCoins;
    let levelInfo = calculateLevelProgress(profile.totalXpEarned);
    profile.currentLevel = levelInfo.level;
    profile.currentRank = levelInfo.rank;

    // 5. Evaluate one-time achievements
    const unlockedAchievements = this.evaluateAchievements(profile, quizAccuracyPercent, now);
    let achievementBonusXp = 0;
    let achievementBonusCoins = 0;
    for (const ach of unlockedAchievements) {
      const def = this.getAllAchievementDefs().find((d) => d.id === ach.achievementId);
      if (def) {
        achievementBonusXp += def.xpBonus;
        achievementBonusCoins += def.coinBonus;
      }
    }
    if (achievementBonusXp > 0 || achievementBonusCoins > 0) {
      profile.totalXP += achievementBonusXp;
      profile.totalXpEarned = (profile.totalXpEarned || 0) + achievementBonusXp;
      profile.availableCoins += achievementBonusCoins;
      profile.totalCoinsEarned = (profile.totalCoinsEarned || 0) + achievementBonusCoins;
      levelInfo = calculateLevelProgress(profile.totalXpEarned);
      profile.currentLevel = levelInfo.level;
      profile.currentRank = levelInfo.rank;
    }

    profile.updatedAt = now;

    const totalXpAwarded = xpAwarded + missionBonusXp + achievementBonusXp;
    const totalCoinsAwarded = coinsAwarded + missionBonusCoins + achievementBonusCoins;

    const txId = `tx_${now}_${crypto.randomBytes(4).toString('hex')}`;
    const transaction: GamificationTransaction = {
      id: txId,
      idempotencyKey,
      uid,
      activityType: payload.activityType,
      title: activityTitle,
      subject,
      chapter,
      xpDelta: totalXpAwarded,
      coinsDelta: totalCoinsAwarded,
      createdAt: now,
      verified: true,
      receiptSignature: signReceipt({
        id: txId,
        uid,
        activityType: payload.activityType,
        xpDelta: totalXpAwarded,
        coinsDelta: totalCoinsAwarded,
        createdAt: now,
      }),
      metadata: {
        baseXp: xpAwarded,
        missionBonusXp,
        achievementBonusXp,
        ...(quizAccuracyPercent !== null ? { accuracyPercent: quizAccuracyPercent } : {}),
      },
    };

    this.state.processedKeys[compositeKey] = { uid, txId, processedAt: now };
    this.state.fingerprints[fpKey] = now;
    this.recordTransaction(transaction);
    this.saveState();

    return {
      success: true,
      message: `Earned +${totalXpAwarded} XP and +${totalCoinsAwarded} Coins`,
      xpAwarded: totalXpAwarded,
      coinsAwarded: totalCoinsAwarded,
      leveledUp: profile.currentLevel > previousLevel,
      previousLevel,
      newLevel: profile.currentLevel,
      newRank: profile.currentRank,
      unlockedAchievements,
      completedMissions,
      transaction,
      profile,
      doubleXpApplied,
    };
  }

  private updateSubjectPerformance(
    profile: GamificationProfileState,
    subject: string,
    deltas: {
      quizzesDelta?: number;
      questionsDelta?: number;
      correctDelta?: number;
      chaptersDelta?: number;
      revisionsDelta?: number;
      weakTopics?: string[];
    }
  ): void {
    const key = subject.trim() || 'General';
    const existing: SubjectPerformanceStats = profile.subjectStats[key] || {
      subject: key,
      quizzesCompleted: 0,
      questionsAnswered: 0,
      correctAnswers: 0,
      accuracyPercent: 0,
      chaptersCompleted: 0,
      revisionsCompleted: 0,
      lastStudiedAt: Date.now(),
      weakTopics: [],
    };
    existing.quizzesCompleted += deltas.quizzesDelta || 0;
    existing.questionsAnswered += deltas.questionsDelta || 0;
    existing.correctAnswers += deltas.correctDelta || 0;
    existing.chaptersCompleted += deltas.chaptersDelta || 0;
    existing.revisionsCompleted += deltas.revisionsDelta || 0;
    existing.lastStudiedAt = Date.now();
    existing.accuracyPercent =
      existing.questionsAnswered > 0
        ? Math.round((existing.correctAnswers / existing.questionsAnswered) * 100)
        : existing.accuracyPercent;
    if (deltas.weakTopics && deltas.weakTopics.length > 0) {
      const merged = new Set([
        ...deltas.weakTopics.map((t) => sanitizeShortText(t, 80)).filter(Boolean),
        ...existing.weakTopics,
      ]);
      existing.weakTopics = Array.from(merged).slice(0, 6);
    }
    profile.subjectStats[key] = existing;
  }

  private evaluateAchievements(
    profile: GamificationProfileState,
    latestQuizAccuracy: number | null,
    now: number
  ): UnlockedAchievementRecord[] {
    const unlockedSet = new Set(profile.achievements.map((a) => a.achievementId));
    const newlyUnlocked: UnlockedAchievementRecord[] = [];

    const checkAndUnlock = (id: string, condition: boolean) => {
      if (!condition || unlockedSet.has(id)) return;
      const def = this.getAllAchievementDefs().find((a) => a.id === id);
      if (!def) return;
      const rec: UnlockedAchievementRecord = {
        achievementId: def.id,
        title: def.title,
        description: def.description,
        rarity: def.rarity,
        iconKey: def.iconKey,
        unlockedAt: now,
      };
      profile.achievements.push(rec);
      unlockedSet.add(id);
      newlyUnlocked.push(rec);
    };

    const totalMeaningful =
      profile.totalTutorSessions +
      profile.totalQuizzesCompleted +
      profile.totalChaptersCompleted +
      profile.totalRevisionsCompleted;

    checkAndUnlock('first_step', totalMeaningful >= 1);
    checkAndUnlock('quiz_starter', profile.totalQuizzesCompleted >= 1);
    checkAndUnlock('perfect_scholar', latestQuizAccuracy === 100);
    checkAndUnlock('consistent_learner', Math.max(profile.currentStreak, profile.longestStreak) >= 7);
    checkAndUnlock('knowledge_explorer', profile.totalChaptersCompleted >= 10);
    checkAndUnlock('mathematics_master', profile.totalMathQuestionsSolved >= 50);
    checkAndUnlock('science_genius', profile.totalScienceQuizzesCompleted >= 20);
    checkAndUnlock('revision_champion', profile.totalRevisionsCompleted >= 20);
    checkAndUnlock(
      'chapter_master',
      latestQuizAccuracy !== null && latestQuizAccuracy >= 80 && profile.totalChaptersCompleted >= 1
    );
    checkAndUnlock('learning_legend', profile.currentLevel >= 50);

    return newlyUnlocked;
  }

  public purchaseCosmetic(uid: string, itemId: string): {
    success: boolean;
    message: string;
    profile: GamificationProfileState;
    transaction?: GamificationTransaction;
  } {
    const profile = this.ensureProfile(uid);
    const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
    if (!item) {
      throw new Error('Selected customization item does not exist.');
    }
    if (profile.ownedCosmetics.includes(item.id)) {
      return {
        success: true,
        message: `${item.name} is already in your collection.`,
        profile,
      };
    }
    if (profile.availableCoins < item.costCoins) {
      throw new Error(`You need ${item.costCoins} Coins to unlock ${item.name} (you have ${profile.availableCoins}).`);
    }

    const now = Date.now();
    profile.availableCoins -= item.costCoins;
    profile.totalCoinsRedeemed = (profile.totalCoinsRedeemed || 0) + item.costCoins;
    profile.ownedCosmetics.push(item.id);
    profile.equippedCosmetics[item.category] = item.id;
    profile.updatedAt = now;

    const txId = `cos_${now}_${crypto.randomBytes(4).toString('hex')}`;
    const tx: GamificationTransaction = {
      id: txId,
      idempotencyKey: `purchase_${uid}_${item.id}`,
      uid,
      activityType: 'cosmetic_purchase',
      title: `Unlocked Cosmetic: ${item.name}`,
      xpDelta: 0,
      coinsDelta: -item.costCoins,
      createdAt: now,
      verified: true,
      receiptSignature: signReceipt({
        id: txId,
        uid,
        activityType: 'cosmetic_purchase',
        xpDelta: 0,
        coinsDelta: -item.costCoins,
        createdAt: now,
      }),
    };
    this.recordTransaction(tx);
    this.saveState();

    return {
      success: true,
      message: `Unlocked and equipped ${item.name}!`,
      profile,
      transaction: tx,
    };
  }

  public equipCosmetic(
    uid: string,
    category: CosmeticCategory,
    itemId: string | null
  ): GamificationProfileState {
    const profile = this.ensureProfile(uid);
    if (itemId === null) {
      delete profile.equippedCosmetics[category];
    } else {
      const item = COSMETIC_CATALOG.find((c) => c.id === itemId && c.category === category);
      if (!item || !profile.ownedCosmetics.includes(itemId)) {
        throw new Error('You must unlock this customization item first.');
      }
      profile.equippedCosmetics[category] = itemId;
    }
    profile.updatedAt = Date.now();
    this.saveState();
    return profile;
  }

  /**
   * Authoritative, atomic SJ Rewards Store redemption supporting both SJ Coins and XP.
   * Never trusts client-supplied balances or prices — always looks up authoritative pricing from STORE_REWARDS_CATALOG.
   */
  public redeemStoreReward(
    uid: string,
    rewardId: string,
    idempotencyKey: string,
    existingSnapshot?: Partial<GamificationProfileState>,
    paymentMethod: RewardPaymentMethod = 'coins'
  ): RewardRedemptionResult {
    const cleanUid = sanitizeShortText(uid, 128);
    const cleanRewardId = sanitizeShortText(rewardId, 80);
    const cleanKey = sanitizeShortText(idempotencyKey, 160);
    if (!cleanUid || !cleanRewardId || !cleanKey) {
      throw new Error('Valid user identity, rewardId, and idempotencyKey are required.');
    }

    const method: RewardPaymentMethod = paymentMethod === 'xp' ? 'xp' : 'coins';

    const reward = getStoreRewardById(cleanRewardId);
    if (!reward) {
      throw new Error('Selected reward does not exist in the SJ Rewards Store.');
    }

    const now = Date.now();
    if (!isRewardCurrentlyAvailable(reward, now)) {
      throw new Error(`${reward.name} is no longer available for redemption.`);
    }

    const profile = this.ensureProfile(cleanUid, { existingSnapshot });
    if (!Array.isArray(profile.inventory)) profile.inventory = [];
    if (!Array.isArray(profile.redemptions)) profile.redemptions = [];
    if (!profile.equippedRewards) profile.equippedRewards = {};

    // 1. Strict idempotency guard — prevents double spending & duplicate retries
    const compositeKey = `${cleanUid}::redeem::${cleanKey}`;
    if (this.state.processedKeys[compositeKey]) {
      const existingRedemption = profile.redemptions.find((r) => r.idempotencyKey === cleanKey);
      const existingInv = profile.inventory.find((it) => it.rewardId === reward.id);
      return {
        success: true,
        duplicate: true,
        message: `${reward.name} was already redeemed.`,
        profile,
        redemption: existingRedemption,
        inventoryItem: existingInv,
      };
    }

    // 2. Permanent rewards cannot be redeemed twice
    if (reward.kind === 'permanent') {
      const alreadyOwned = profile.inventory.some((it) => it.rewardId === reward.id);
      if (alreadyOwned) {
        throw new Error(`You already own ${reward.name}. Visit My Inventory to equip it!`);
      }
    }

    // 3. Authoritative balance check & atomic deduction (XP or SJ Coins)
    const costXp = getRewardXpCost(reward);
    const costCoins = reward.costCoins;

    if (method === 'xp') {
      if (profile.totalXP < costXp) {
        const shortage = costXp - profile.totalXP;
        throw new Error(
          `You need ${shortage} more XP to redeem ${reward.name}. Complete quizzes and study missions to earn more XP!`
        );
      }
      profile.totalXP -= costXp;
      profile.totalXpSpent = (profile.totalXpSpent || 0) + costXp;
    } else {
      if (profile.availableCoins < costCoins) {
        const shortage = costCoins - profile.availableCoins;
        throw new Error(
          `You need ${shortage} more SJ Coins to redeem ${reward.name}. Complete quizzes and study missions to earn more!`
        );
      }
      profile.availableCoins -= costCoins;
      profile.totalCoinsRedeemed = (profile.totalCoinsRedeemed || 0) + costCoins;
    }

    let inventoryItem: StudentInventoryItem;
    let activationStatus: RewardRedemptionRecord['activationStatus'] = 'ready';
    let mysteryOutcome: RewardRedemptionResult['mysteryOutcome'] | undefined;

    if (reward.slot === 'mystery_box') {
      // Server-side deterministic-fair surprise reward resolution
      const roll = crypto.randomInt(0, 100);
      if (roll < 45) {
        const bonusCoins = 250;
        profile.availableCoins += bonusCoins;
        profile.totalCoinsEarned = (profile.totalCoinsEarned || 0) + bonusCoins;
        mysteryOutcome = {
          title: 'Golden Coin Vault!',
          detail: `Your Mystery Box revealed +${bonusCoins} bonus SJ Coins added directly to your wallet!`,
          bonusCoins,
        };
      } else if (roll < 80) {
        const hours = 24;
        const base = Math.max(now, profile.activeDoubleXpUntil || now);
        profile.activeDoubleXpUntil = base + hours * 60 * 60 * 1000;
        mysteryOutcome = {
          title: '24-Hour Double XP Surge!',
          detail: 'Your Mystery Box activated a 2× Quiz XP Booster for the next 24 hours!',
          doubleXpHours: hours,
        };
      } else {
        const bonusCoins = 600;
        profile.availableCoins += bonusCoins;
        profile.totalCoinsEarned = (profile.totalCoinsEarned || 0) + bonusCoins;
        mysteryOutcome = {
          title: 'Jackpot Scholar Treasure!',
          detail: `Rare discovery! +${bonusCoins} bonus SJ Coins added straight to your wallet!`,
          bonusCoins,
        };
      }

      const itemId = `inv_${reward.id}_${now}_${crypto.randomBytes(3).toString('hex')}`;
      inventoryItem = {
        id: itemId,
        rewardId: reward.id,
        name: reward.name,
        category: reward.category,
        slot: reward.slot,
        kind: 'consumable',
        acquiredAt: now,
        status: 'used',
        usesRemaining: 0,
        totalUses: 1,
        activatedAt: now,
        lastRewardOutcome: `${mysteryOutcome.title} — ${mysteryOutcome.detail}`,
      };
      profile.inventory.unshift(inventoryItem);
      activationStatus = 'used';
    } else if (reward.kind === 'consumable') {
      const addedUses = Math.max(1, reward.usesPerRedemption || 1);
      const existing = profile.inventory.find((it) => it.rewardId === reward.id);
      if (existing) {
        existing.usesRemaining = (existing.usesRemaining || 0) + addedUses;
        existing.totalUses = (existing.totalUses || 0) + addedUses;
        if (existing.status === 'used' || existing.status === 'expired') {
          existing.status = 'owned';
        }
        inventoryItem = existing;
      } else {
        inventoryItem = {
          id: `inv_${reward.id}`,
          rewardId: reward.id,
          name: reward.name,
          category: reward.category,
          slot: reward.slot,
          kind: 'consumable',
          acquiredAt: now,
          status: 'owned',
          usesRemaining: addedUses,
          totalUses: addedUses,
        };
        profile.inventory.unshift(inventoryItem);
      }
      activationStatus = 'ready';
    } else {
      // Permanent cosmetic/achievement/dashboard reward
      inventoryItem = {
        id: `inv_${reward.id}`,
        rewardId: reward.id,
        name: reward.name,
        category: reward.category,
        slot: reward.slot,
        kind: 'permanent',
        acquiredAt: now,
        status: 'owned',
        ...(reward.id === 'reward_exclusive_avatars'
          ? { selectedVariant: EXCLUSIVE_AVATAR_VARIANTS[0].id }
          : {}),
      };
      profile.inventory.unshift(inventoryItem);
      if (reward.cosmeticCategoryBridge && !profile.ownedCosmetics.includes(reward.id)) {
        profile.ownedCosmetics.push(reward.id);
      }
      activationStatus = 'ready';
    }

    const xpDelta = method === 'xp' ? -costXp : 0;
    const coinsDelta = method === 'coins' ? -costCoins : 0;

    const txId = `rew_${now}_${crypto.randomBytes(4).toString('hex')}`;
    const receiptSignature = signReceipt({
      id: txId,
      uid: cleanUid,
      activityType: 'reward_redemption',
      xpDelta,
      coinsDelta,
      createdAt: now,
    });

    const transaction: GamificationTransaction = {
      id: txId,
      idempotencyKey: cleanKey,
      uid: cleanUid,
      activityType: 'reward_redemption',
      title: method === 'xp' ? `Redeemed with XP: ${reward.name}` : `Redeemed: ${reward.name}`,
      xpDelta,
      coinsDelta,
      createdAt: now,
      verified: true,
      receiptSignature,
      metadata: {
        rewardId: reward.id,
        category: reward.category,
        kind: reward.kind,
        paymentMethod: method,
      },
    };

    const redemption: RewardRedemptionRecord = {
      id: `red_${now}_${crypto.randomBytes(4).toString('hex')}`,
      idempotencyKey: cleanKey,
      uid: cleanUid,
      rewardId: reward.id,
      rewardName: reward.name,
      category: reward.category,
      slot: reward.slot,
      kind: reward.kind,
      paymentMethod: method,
      coinsSpent: method === 'coins' ? costCoins : 0,
      xpSpent: method === 'xp' ? costXp : 0,
      redeemedAt: now,
      transactionStatus: 'completed',
      activationStatus,
      inventoryItemId: inventoryItem.id,
      outcomeSummary: mysteryOutcome ? `${mysteryOutcome.title}: ${mysteryOutcome.detail}` : undefined,
      receiptSignature,
    };

    profile.redemptions.unshift(redemption);
    profile.redemptions = profile.redemptions.slice(0, 150);
    profile.updatedAt = now;

    this.state.processedKeys[compositeKey] = { uid: cleanUid, txId, processedAt: now };
    this.recordTransaction(transaction);
    this.saveState();

    return {
      success: true,
      message: mysteryOutcome
        ? `Opened ${reward.name}! ${mysteryOutcome.title}`
        : `Successfully redeemed ${reward.name}!`,
      profile,
      redemption,
      inventoryItem,
      transaction,
      mysteryOutcome,
    };
  }

  public equipStoreReward(
    uid: string,
    slot: RewardSlot,
    rewardId: string | null,
    avatarVariant?: string,
    existingSnapshot?: Partial<GamificationProfileState>
  ): GamificationProfileState {
    const profile = this.ensureProfile(uid, { existingSnapshot });
    if (!profile.equippedRewards) profile.equippedRewards = {};
    if (!Array.isArray(profile.inventory)) profile.inventory = [];
    if (!Array.isArray(profile.redemptions)) profile.redemptions = [];

    if (rewardId === null) {
      const prevRewardId = profile.equippedRewards[slot];
      delete profile.equippedRewards[slot];
      if (prevRewardId) {
        const prevMeta = getStoreRewardById(prevRewardId);
        if (prevMeta?.cosmeticCategoryBridge && profile.equippedCosmetics[prevMeta.cosmeticCategoryBridge] === prevRewardId) {
          delete profile.equippedCosmetics[prevMeta.cosmeticCategoryBridge];
        }
      }
      for (const item of profile.inventory) {
        if (item.slot === slot && item.kind === 'permanent') {
          item.status = 'owned';
        }
      }
      for (const red of profile.redemptions) {
        if (red.slot === slot && red.activationStatus === 'equipped') {
          red.activationStatus = 'ready';
        }
      }
    } else {
      const reward = getStoreRewardById(rewardId);
      if (!reward || reward.slot !== slot) {
        throw new Error('Invalid reward or slot.');
      }
      const owned = profile.inventory.find((it) => it.rewardId === rewardId);
      if (!owned) {
        throw new Error(`You must redeem ${reward.name} before equipping it.`);
      }

      profile.equippedRewards[slot] = rewardId;
      if (reward.cosmeticCategoryBridge) {
        profile.equippedCosmetics[reward.cosmeticCategoryBridge] = rewardId;
      }
      if (reward.id === 'reward_exclusive_avatars') {
        const validVariant = EXCLUSIVE_AVATAR_VARIANTS.find((v) => v.id === avatarVariant);
        const chosen = validVariant ? validVariant.id : owned.selectedVariant || EXCLUSIVE_AVATAR_VARIANTS[0].id;
        owned.selectedVariant = chosen;
        profile.selectedAvatarVariant = chosen;
      }

      for (const item of profile.inventory) {
        if (item.slot === slot && item.kind === 'permanent') {
          item.status = item.rewardId === rewardId ? 'equipped' : 'owned';
        }
      }
      for (const red of profile.redemptions) {
        if (red.slot === slot && red.kind === 'permanent') {
          red.activationStatus = red.rewardId === rewardId ? 'equipped' : 'ready';
        }
      }
    }

    profile.updatedAt = Date.now();
    this.saveState();
    return profile;
  }

  public activateConsumableReward(
    uid: string,
    inventoryItemId: string,
    existingSnapshot?: Partial<GamificationProfileState>
  ): {
    success: boolean;
    message: string;
    profile: GamificationProfileState;
    expiresAt?: number;
  } {
    const profile = this.ensureProfile(uid, { existingSnapshot });
    if (!Array.isArray(profile.inventory)) profile.inventory = [];
    if (!Array.isArray(profile.redemptions)) profile.redemptions = [];

    const item = profile.inventory.find(
      (it) => it.id === inventoryItemId || it.rewardId === inventoryItemId
    );
    if (!item) {
      throw new Error('Reward item not found in your inventory.');
    }
    if (item.kind !== 'consumable') {
      throw new Error('This reward is permanent and can be equipped directly.');
    }
    const usesLeft = Math.max(0, Number(item.usesRemaining || 0));
    if (usesLeft <= 0) {
      throw new Error(`No remaining uses left for ${item.name}. Redeem another pack in the store!`);
    }

    const reward = getStoreRewardById(item.rewardId);
    const now = Date.now();

    if (item.rewardId === 'reward_double_xp_booster') {
      const durationHours = reward?.durationHours || 24;
      const baseTime = Math.max(now, profile.activeDoubleXpUntil || now);
      const expiresAt = baseTime + durationHours * 60 * 60 * 1000;
      profile.activeDoubleXpUntil = expiresAt;

      item.usesRemaining = usesLeft - 1;
      item.activatedAt = now;
      item.expiresAt = expiresAt;
      item.status = 'active';

      // Update the oldest 'ready' redemption record for this booster
      const readyRedemption = [...profile.redemptions]
        .reverse()
        .find((r) => r.rewardId === item.rewardId && r.activationStatus === 'ready');
      if (readyRedemption) {
        readyRedemption.activationStatus = 'active';
      }

      profile.updatedAt = now;
      this.saveState();
      return {
        success: true,
        message: `Double XP Booster activated! Earn 2× Quiz XP for the next ${durationHours} hours.`,
        profile,
        expiresAt,
      };
    }

    throw new Error('This consumable reward cannot be activated manually.');
  }

  public getRewardsCatalog() {
    return STORE_REWARDS_CATALOG;
  }

  public updatePreferences(uid: string, leaderboardOptOut: boolean): GamificationProfileState {
    const profile = this.ensureProfile(uid);
    profile.leaderboardOptOut = Boolean(leaderboardOptOut);
    profile.updatedAt = Date.now();
    this.saveState();
    return profile;
  }

  public getLeaderboard(options: {
    type: 'class' | 'subject' | 'weekly' | 'monthly' | 'friends';
    classNumber?: StudentClassNumber;
    board?: string;
    subject?: string;
    friendUids?: string[];
    requesterUid?: string;
  }): GamificationLeaderboardEntry[] {
    const now = Date.now();
    const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
    const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const friendSet = new Set([...(options.friendUids || []), ...(options.requesterUid ? [options.requesterUid] : [])]);

    const entries: GamificationLeaderboardEntry[] = [];

    for (const profile of Object.values(this.state.profiles)) {
      if (profile.isDemoAccount) continue;
      if (profile.leaderboardOptOut && profile.uid !== options.requesterUid) continue;
      // Do not compare unrelated curricula/classes when filtering by class
      if (options.type === 'class' && options.classNumber && profile.classNumber !== options.classNumber) {
        continue;
      }
      if (options.type === 'friends' && !friendSet.has(profile.uid)) {
        continue;
      }

      const txs = this.state.transactions[profile.uid] || [];
      let periodXP = profile.totalXP;
      if (options.type === 'weekly') {
        periodXP = txs
          .filter((t) => t.createdAt >= weekCutoff && t.xpDelta > 0)
          .reduce((sum, t) => sum + t.xpDelta, 0);
      } else if (options.type === 'monthly') {
        periodXP = txs
          .filter((t) => t.createdAt >= monthCutoff && t.xpDelta > 0)
          .reduce((sum, t) => sum + t.xpDelta, 0);
      } else if (options.type === 'subject' && options.subject) {
        const subjLower = options.subject.toLowerCase();
        periodXP = txs
          .filter((t) => (t.subject || '').toLowerCase().includes(subjLower) && t.xpDelta > 0)
          .reduce((sum, t) => sum + t.xpDelta, 0);
      }

      const subjectValues = Object.values(profile.subjectStats || {});
      const totalQ = subjectValues.reduce((a, s) => a + s.questionsAnswered, 0);
      const totalC = subjectValues.reduce((a, s) => a + s.correctAnswers, 0);
      const averageAccuracy = totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;

      entries.push({
        uid: profile.uid,
        displayName: createPrivacySafeDisplayName(profile.displayName),
        classNumber: profile.classNumber,
        board: profile.board,
        subject: options.subject,
        totalXP: profile.totalXP,
        periodXP: periodXP || profile.totalXP,
        currentLevel: profile.currentLevel,
        currentRank: profile.currentRank,
        quizzesCompleted: profile.totalQuizzesCompleted,
        averageAccuracy,
        equippedFrame: profile.equippedCosmetics?.profile_frame,
        updatedAt: profile.updatedAt,
      });
    }

    return entries
      .sort((a, b) => b.periodXP - a.periodXP || b.totalXP - a.totalXP)
      .slice(0, 50);
  }

  public updateAdminConfig(adminEmail: string, partial: Partial<RewardRuleConfig>): RewardRuleConfig {
    const next = { ...this.state.config };
    const keys = Object.keys(DEFAULT_REWARD_CONFIG) as (keyof RewardRuleConfig)[];
    for (const k of keys) {
      if (partial[k] !== undefined) {
        const val = Math.floor(Number(partial[k]));
        if (Number.isFinite(val) && val >= 0 && val <= 500) {
          next[k] = val;
        }
      }
    }
    this.state.config = next;
    this.state.auditLogs.unshift({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      adminEmail,
      action: 'UPDATE_REWARD_CONFIG',
      summary: `Updated reward configuration (Tutor=${next.tutorSessionXp}XP, Quiz=${next.quizCompleteXp}XP, Chapter=${next.chapterCompleteXp}XP).`,
      createdAt: Date.now(),
    });
    this.state.auditLogs = this.state.auditLogs.slice(0, 100);
    this.saveState();
    return { ...this.state.config };
  }

  public addAdminAchievement(
    adminEmail: string,
    ach: Omit<AchievementDefinition, 'id'>
  ): AchievementDefinition {
    const id = `custom_${sanitizeShortText(ach.title, 28, 'badge')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36).slice(-4)}`;
    const created: AchievementDefinition = {
      id,
      title: sanitizeShortText(ach.title, 50, 'Special Honor'),
      description: sanitizeShortText(ach.description, 140, 'Awarded for academic excellence.'),
      rarity: ach.rarity || 'Rare',
      iconKey: sanitizeShortText(ach.iconKey, 24, 'award'),
      xpBonus: Math.min(200, Math.max(0, Math.floor(Number(ach.xpBonus || 25)))),
      coinBonus: Math.min(100, Math.max(0, Math.floor(Number(ach.coinBonus || 10)))),
    };
    this.state.customAchievements.push(created);
    this.state.auditLogs.unshift({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      adminEmail,
      action: 'CREATE_ACHIEVEMENT',
      summary: `Created achievement "${created.title}" (${created.rarity}).`,
      createdAt: Date.now(),
    });
    this.state.auditLogs = this.state.auditLogs.slice(0, 100);
    this.saveState();
    return created;
  }

  public getAdminOverview() {
    const profiles = Object.values(this.state.profiles).filter((p) => !p.isDemoAccount);
    const totalStudents = profiles.length;
    const totalXpIssued = profiles.reduce((s, p) => s + p.totalXP, 0);
    const totalCoinsInCirculation = profiles.reduce((s, p) => s + p.availableCoins, 0);
    const totalQuizzes = profiles.reduce((s, p) => s + p.totalQuizzesCompleted, 0);
    const totalChapters = profiles.reduce((s, p) => s + p.totalChaptersCompleted, 0);
    const totalRevisions = profiles.reduce((s, p) => s + p.totalRevisionsCompleted, 0);
    const classDistribution: Record<string, number> = {};
    for (const p of profiles) {
      const k = `Class ${p.classNumber}`;
      classDistribution[k] = (classDistribution[k] || 0) + 1;
    }

    return {
      config: this.getConfig(),
      achievements: this.getAllAchievementDefs(),
      cosmetics: COSMETIC_CATALOG,
      analytics: {
        totalStudents,
        totalXpIssued,
        totalCoinsInCirculation,
        totalQuizzes,
        totalChapters,
        totalRevisions,
        classDistribution,
      },
      fraudAlerts: this.state.fraudAlerts.slice(0, 25),
      auditLogs: this.state.auditLogs.slice(0, 40),
    };
  }
}

export const gamificationEngine = new GamificationEngine();
