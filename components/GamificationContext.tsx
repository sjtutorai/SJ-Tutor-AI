import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  Award,
  Coins,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { auth } from '../firebaseConfig';
import {
  AchievementDefinition,
  buildMissionsForStudent,
  calculateLevelProgress,
  ClassAdaptiveProfile,
  COSMETIC_CATALOG,
  CosmeticCategory,
  CosmeticItem,
  DEFAULT_REWARD_CONFIG,
  GamificationActivityType,
  GamificationLeaderboardEntry,
  GamificationProfileState,
  GamificationTransaction,
  getClassAdaptiveProfile,
  getLocalDateKey,
  getLocalWeekKey,
  INITIAL_ACHIEVEMENTS,
  LevelProgressInfo,
  MissionProgressItem,
  parseStudentClassNumber,
  RewardRuleConfig,
  StudentClassNumber,
  UnlockedAchievementRecord,
} from '../shared/gamificationConfig';
import {
  activateConsumableRewardItem,
  ClientLearningEventResponse,
  ClientRewardRedemptionResponse,
  equipCosmeticItem,
  equipStoreRewardItem,
  fetchGamificationLeaderboard,
  purchaseCosmeticItem,
  readFirestoreGamificationSnapshot,
  readFirestoreGamificationTransactions,
  readFirestoreRewardRedemptions,
  redeemStoreRewardItem,
  saveGamificationStateToFirestore,
  submitLearningEvent,
  subscribeToGamificationProfile,
  syncGamificationProfile,
  updateLeaderboardPrivacy,
} from '../services/gamificationService';
import {
  RewardPaymentMethod,
  RewardRedemptionRecord,
  RewardSlot,
  STORE_REWARDS_CATALOG,
  StoreRewardItem,
  StudentInventoryItem,
} from '../shared/rewardsCatalog';
import { safeLocalStorageSet } from '../utils/storageGuard';

interface CelebrationToastItem {
  id: string;
  kind: 'xp' | 'mission' | 'achievement' | 'info';
  title: string;
  subtitle?: string;
  xpDelta?: number;
  coinsDelta?: number;
}

interface LevelUpBannerState {
  previousLevel: number;
  newLevel: number;
  newRank: string;
}

interface StudentIdentitySyncInput {
  uid: string;
  displayName?: string;
  grade?: string;
  board?: string;
}

export interface RecordLearningEventOptions {
  uid?: string;
  displayName?: string;
  grade?: string;
  board?: string;
  activityType: GamificationActivityType;
  idempotencyKey: string;
  subject?: string;
  chapter?: string;
  totalQuestions?: number;
  answeredQuestions?: number;
  correctAnswers?: number;
  durationSeconds?: number;
  weakTopics?: string[];
  isTimedMock?: boolean;
  meaningfulTurns?: number;
  knowledgeCheckPassed?: boolean;
  recalledCards?: number;
  goalId?: string;
  goalTitle?: string;
  streakDays?: number;
  silent?: boolean;
}

interface GamificationContextValue {
  profile: GamificationProfileState | null;
  levelInfo: LevelProgressInfo;
  adaptiveProfile: ClassAdaptiveProfile;
  transactions: GamificationTransaction[];
  config: RewardRuleConfig;
  achievementsCatalog: AchievementDefinition[];
  cosmeticsCatalog: CosmeticItem[];
  rewardsCatalog: StoreRewardItem[];
  isDoubleXpActive: boolean;
  doubleXpExpiresAt: number;
  isLoading: boolean;
  isQuizOrExamActive: boolean;
  setQuizOrExamActive: (active: boolean) => void;
  syncStudentIdentity: (identity: StudentIdentitySyncInput) => Promise<void>;
  clearStudentIdentity: () => void;
  refreshProfile: () => Promise<void>;
  recordLearningEvent: (
    opts: RecordLearningEventOptions
  ) => Promise<ClientLearningEventResponse | null>;
  purchaseCosmetic: (itemId: string) => Promise<{ success: boolean; message: string }>;
  equipCosmetic: (category: CosmeticCategory, itemId: string | null) => Promise<void>;
  redeemReward: (
    rewardId: string,
    paymentMethod?: RewardPaymentMethod
  ) => Promise<ClientRewardRedemptionResponse>;
  equipReward: (slot: RewardSlot, rewardId: string | null, avatarVariant?: string) => Promise<void>;
  activateReward: (
    inventoryItemId: string
  ) => Promise<{ success: boolean; message: string; expiresAt?: number }>;
  setLeaderboardOptOut: (optOut: boolean) => Promise<void>;
  fetchLeaderboard: (params: {
    type: 'class' | 'subject' | 'weekly' | 'monthly' | 'friends';
    classNumber?: StudentClassNumber;
    board?: string;
    subject?: string;
    friendUids?: string[];
  }) => Promise<GamificationLeaderboardEntry[]>;
}

const DEFAULT_LEVEL_INFO = calculateLevelProgress(0);
const DEFAULT_ADAPTIVE = getClassAdaptiveProfile('10', 'CBSE');

const GamificationContext = createContext<GamificationContextValue>({
  profile: null,
  levelInfo: DEFAULT_LEVEL_INFO,
  adaptiveProfile: DEFAULT_ADAPTIVE,
  transactions: [],
  config: DEFAULT_REWARD_CONFIG,
  achievementsCatalog: INITIAL_ACHIEVEMENTS,
  cosmeticsCatalog: COSMETIC_CATALOG,
  rewardsCatalog: STORE_REWARDS_CATALOG,
  isDoubleXpActive: false,
  doubleXpExpiresAt: 0,
  isLoading: false,
  isQuizOrExamActive: false,
  setQuizOrExamActive: () => {},
  syncStudentIdentity: async () => {},
  clearStudentIdentity: () => {},
  refreshProfile: async () => {},
  recordLearningEvent: async () => null,
  purchaseCosmetic: async () => ({ success: false, message: 'Not initialized' }),
  equipCosmetic: async () => {},
  redeemReward: async () => ({
    success: false,
    message: 'Not initialized',
    profile: {} as GamificationProfileState,
  }),
  equipReward: async () => {},
  activateReward: async () => ({ success: false, message: 'Not initialized' }),
  setLeaderboardOptOut: async () => {},
  fetchLeaderboard: async () => [],
});

export const useGamification = () => useContext(GamificationContext);

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const GamificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<GamificationProfileState | null>(null);
  const [activeIdentity, setActiveIdentity] = useState<StudentIdentitySyncInput | null>(null);
  const [transactions, setTransactions] = useState<GamificationTransaction[]>([]);
  const [config, setConfig] = useState<RewardRuleConfig>(DEFAULT_REWARD_CONFIG);
  const [achievementsCatalog, setAchievementsCatalog] =
    useState<AchievementDefinition[]>(INITIAL_ACHIEVEMENTS);
  const [cosmeticsCatalog, setCosmeticsCatalog] = useState<CosmeticItem[]>(COSMETIC_CATALOG);
  const [isLoading, setIsLoading] = useState(false);
  const [isQuizOrExamActive, setQuizOrExamActive] = useState(false);

  const [visibleToasts, setVisibleToasts] = useState<CelebrationToastItem[]>([]);
  const [levelUpModal, setLevelUpModal] = useState<LevelUpBannerState | null>(null);

  const identityRef = useRef<StudentIdentitySyncInput | null>(null);
  const profileRef = useRef<GamificationProfileState | null>(null);
  const localProcessedKeysRef = useRef<Set<string>>(new Set());
  const queuedToastsRef = useRef<CelebrationToastItem[]>([]);
  const queuedLevelUpRef = useRef<LevelUpBannerState | null>(null);
  const quizActiveRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
    if (profile?.uid) {
      safeLocalStorageSet(`sjtutor_gamification_profile_${profile.uid}`, JSON.stringify(profile));
    }
  }, [profile]);

  useEffect(() => {
    quizActiveRef.current = isQuizOrExamActive;
    if (!isQuizOrExamActive) {
      // Flush any celebrations held during active quiz/exam without interrupting tests
      if (queuedToastsRef.current.length > 0) {
        const pending = [...queuedToastsRef.current];
        queuedToastsRef.current = [];
        pending.forEach((t, idx) => {
          setTimeout(() => {
            setVisibleToasts((prev) => [...prev.slice(-2), t]);
            setTimeout(() => {
              setVisibleToasts((prev) => prev.filter((item) => item.id !== t.id));
            }, 4200);
          }, idx * 350);
        });
      }
      if (queuedLevelUpRef.current) {
        const nextLevelUp = queuedLevelUpRef.current;
        queuedLevelUpRef.current = null;
        setLevelUpModal(nextLevelUp);
        if (!prefersReducedMotion()) {
          confetti({
            particleCount: 55,
            spread: 65,
            origin: { y: 0.65 },
            disableForReducedMotion: true,
          });
        }
      }
    }
  }, [isQuizOrExamActive]);

  const enqueueToast = useCallback((toast: Omit<CelebrationToastItem, 'id'>) => {
    const item: CelebrationToastItem = {
      ...toast,
      id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    };
    if (quizActiveRef.current) {
      queuedToastsRef.current.push(item);
      return;
    }
    setVisibleToasts((prev) => [...prev.slice(-2), item]);
    setTimeout(() => {
      setVisibleToasts((prev) => prev.filter((x) => x.id !== item.id));
    }, 4200);
  }, []);

  const buildMergedProfileFromSnapshot = useCallback(
    (
      identity: StudentIdentitySyncInput,
      snap?: Partial<GamificationProfileState> | null,
      prev?: GamificationProfileState | null
    ): GamificationProfileState => {
      const classNum = parseStudentClassNumber(
        identity.grade ||
          (snap?.classNumber ? String(snap.classNumber) : undefined) ||
          (prev?.classNumber ? String(prev.classNumber) : undefined) ||
          '10'
      );
      const board = identity.board || snap?.board || prev?.board || 'CBSE';
      const dateKey = getLocalDateKey();
      const weekKey = getLocalWeekKey();
      const snapXpAvail = Math.max(0, Math.floor(Number(snap?.totalXP || 0)));
      const prevXpAvail = Math.max(0, Math.floor(Number(prev?.totalXP || 0)));
      const snapXpSpent = Math.max(0, Math.floor(Number(snap?.totalXpSpent || 0)));
      const prevXpSpent = Math.max(0, Math.floor(Number(prev?.totalXpSpent || 0)));
      const snapXpEarned = Math.max(Math.floor(Number(snap?.totalXpEarned || 0)), snapXpAvail + snapXpSpent);
      const prevXpEarned = Math.max(Math.floor(Number(prev?.totalXpEarned || 0)), prevXpAvail + prevXpSpent);
      const totalXpEarned = Math.max(snapXpEarned, prevXpEarned);
      const totalXpSpent = Math.max(snapXpSpent, prevXpSpent);
      const totalXP = Math.max(0, totalXpEarned - totalXpSpent);

      const snapAvail = Math.max(0, Math.floor(Number(snap?.availableCoins || 0)));
      const prevAvail = Math.max(0, Math.floor(Number(prev?.availableCoins || 0)));
      const snapRedeemed = Math.max(0, Math.floor(Number(snap?.totalCoinsRedeemed || 0)));
      const prevRedeemed = Math.max(0, Math.floor(Number(prev?.totalCoinsRedeemed || 0)));
      const snapEarned = Math.max(Math.floor(Number(snap?.totalCoinsEarned || 0)), snapAvail + snapRedeemed);
      const prevEarned = Math.max(Math.floor(Number(prev?.totalCoinsEarned || 0)), prevAvail + prevRedeemed);
      const totalCoinsEarned = Math.max(snapEarned, prevEarned);
      const totalCoinsRedeemed = Math.max(snapRedeemed, prevRedeemed);
      const availableCoins = Math.max(0, totalCoinsEarned - totalCoinsRedeemed);
      const level = calculateLevelProgress(totalXpEarned);

      const expectedMissions = buildMissionsForStudent(classNum, dateKey, weekKey, config);
      const mergedMissionMap = new Map<string, MissionProgressItem>();
      [...(prev?.missions || []), ...(snap?.missions || [])].forEach((m) => {
        if (!m?.id) return;
        const existing = mergedMissionMap.get(m.id);
        if (!existing || (m.currentCount || 0) > (existing.currentCount || 0) || m.completed) {
          mergedMissionMap.set(m.id, m);
        }
      });
      const missions = expectedMissions.map((fresh) => {
        const saved = mergedMissionMap.get(fresh.id);
        if (saved && saved.periodKey === fresh.periodKey) {
          return {
            ...fresh,
            currentCount: Math.max(fresh.currentCount, Number(saved.currentCount || 0)),
            completed: Boolean(fresh.completed || saved.completed),
            rewardClaimed: Boolean(fresh.rewardClaimed || saved.rewardClaimed),
          };
        }
        return fresh;
      });

      const mergedAiTasks: Record<string, string[]> = { ...(prev?.completedAiTasks || {}) };
      if (snap?.completedAiTasks && typeof snap.completedAiTasks === 'object') {
        for (const [k, list] of Object.entries(snap.completedAiTasks)) {
          if (Array.isArray(list)) {
            mergedAiTasks[k] = Array.from(new Set([...(mergedAiTasks[k] || []), ...list]));
          }
        }
      }

      const achMap = new Map<string, UnlockedAchievementRecord>();
      [...(prev?.achievements || []), ...(snap?.achievements || [])].forEach((a) => {
        if (a?.achievementId) achMap.set(a.achievementId, a);
      });

      const snapIsNewer = Number(snap?.updatedAt || 0) >= Number(prev?.updatedAt || 0);
      const invMap = new Map<string, StudentInventoryItem>();
      [...(prev?.inventory || []), ...(snap?.inventory || [])].forEach((item) => {
        if (!item?.id) return;
        const existing = invMap.get(item.id);
        if (!existing) {
          invMap.set(item.id, item);
        } else {
          const chosen = snapIsNewer ? item : existing;
          invMap.set(item.id, {
            ...existing,
            ...chosen,
            usesRemaining:
              typeof item.usesRemaining === 'number' && typeof existing.usesRemaining === 'number'
                ? Math.min(item.usesRemaining, existing.usesRemaining)
                : chosen.usesRemaining,
          });
        }
      });

      const redMap = new Map<string, RewardRedemptionRecord>();
      [...(prev?.redemptions || []), ...(snap?.redemptions || [])].forEach((rec) => {
        if (!rec?.id) return;
        const existing = redMap.get(rec.id);
        if (!existing || snapIsNewer) {
          redMap.set(rec.id, rec);
        }
      });

      const equippedRewards = snapIsNewer
        ? { ...(prev?.equippedRewards || {}), ...(snap?.equippedRewards || {}) }
        : { ...(snap?.equippedRewards || {}), ...(prev?.equippedRewards || {}) };

      return {
        uid: identity.uid,
        displayName: identity.displayName || snap?.displayName || prev?.displayName || 'Scholar',
        classNumber: classNum,
        board,
        totalXP,
        totalXpEarned,
        totalXpSpent,
        availableCoins,
        totalCoinsEarned,
        totalCoinsRedeemed,
        currentLevel: level.level,
        currentRank: level.rank,
        currentStreak: Math.max(Number(snap?.currentStreak || 0), Number(prev?.currentStreak || 0)),
        longestStreak: Math.max(Number(snap?.longestStreak || 0), Number(prev?.longestStreak || 0)),
        lastStudyDate: snap?.lastStudyDate || prev?.lastStudyDate || dateKey,
        totalGamesPlayed: Math.max(Number(snap?.totalGamesPlayed || 0), Number(prev?.totalGamesPlayed || 0)),
        totalQuizzesCompleted: Math.max(Number(snap?.totalQuizzesCompleted || 0), Number(prev?.totalQuizzesCompleted || 0)),
        totalChaptersCompleted: Math.max(Number(snap?.totalChaptersCompleted || 0), Number(prev?.totalChaptersCompleted || 0)),
        totalTutorSessions: Math.max(Number(snap?.totalTutorSessions || 0), Number(prev?.totalTutorSessions || 0)),
        totalRevisionsCompleted: Math.max(Number(snap?.totalRevisionsCompleted || 0), Number(prev?.totalRevisionsCompleted || 0)),
        totalMathQuestionsSolved: Math.max(Number(snap?.totalMathQuestionsSolved || 0), Number(prev?.totalMathQuestionsSolved || 0)),
        totalScienceQuizzesCompleted: Math.max(Number(snap?.totalScienceQuizzesCompleted || 0), Number(prev?.totalScienceQuizzesCompleted || 0)),
        totalPracticeQuestionsSolved: Math.max(Number(snap?.totalPracticeQuestionsSolved || 0), Number(prev?.totalPracticeQuestionsSolved || 0)),
        totalStudyGoalsCompleted: Math.max(Number(snap?.totalStudyGoalsCompleted || 0), Number(prev?.totalStudyGoalsCompleted || 0)),
        leaderboardOptOut: Boolean(snap?.leaderboardOptOut ?? prev?.leaderboardOptOut),
        equippedCosmetics: { ...(prev?.equippedCosmetics || {}), ...(snap?.equippedCosmetics || {}) },
        ownedCosmetics: Array.from(new Set([...(prev?.ownedCosmetics || []), ...(snap?.ownedCosmetics || [])])),
        equippedRewards,
        selectedAvatarVariant:
          (snapIsNewer ? snap?.selectedAvatarVariant : prev?.selectedAvatarVariant) ||
          snap?.selectedAvatarVariant ||
          prev?.selectedAvatarVariant,
        inventory: Array.from(invMap.values()),
        redemptions: Array.from(redMap.values())
          .sort((a, b) => b.redeemedAt - a.redeemedAt)
          .slice(0, 150),
        activeDoubleXpUntil: Math.max(
          Number(snap?.activeDoubleXpUntil || 0),
          Number(prev?.activeDoubleXpUntil || 0)
        ),
        achievements: Array.from(achMap.values()),
        missions,
        completedAiTasks: mergedAiTasks,
        subjectStats: { ...(prev?.subjectStats || {}), ...(snap?.subjectStats || {}) },
        examMockHistory:
          Array.isArray(snap?.examMockHistory) && snap.examMockHistory.length > 0
            ? snap.examMockHistory
            : prev?.examMockHistory || [],
        updatedAt: Math.max(Number(snap?.updatedAt || 0), Number(prev?.updatedAt || 0), Date.now()),
      };
    },
    [config]
  );

  const clearStudentIdentity = useCallback(() => {
    identityRef.current = null;
    profileRef.current = null;
    localProcessedKeysRef.current.clear();
    setActiveIdentity(null);
    setProfile(null);
    setTransactions([]);
    setIsLoading(false);
  }, []);

  const syncStudentIdentity = useCallback(
    async (rawIdentity: StudentIdentitySyncInput) => {
      if (!rawIdentity?.uid) return;

      // Never sync a non-owner UID when Firebase Auth is actively signed in as a different non-admin user
      const fbUser = auth?.currentUser;
      const isAdminFb = fbUser?.email?.toLowerCase() === 'sjtutorai@gmail.com';
      const identity: StudentIdentitySyncInput =
        fbUser?.uid && fbUser.uid !== rawIdentity.uid && !isAdminFb
          ? {
              ...rawIdentity,
              uid: fbUser.uid,
              displayName: fbUser.displayName || rawIdentity.displayName,
            }
          : rawIdentity;

      const isSwitchingAccount = Boolean(
        identityRef.current?.uid && identityRef.current.uid !== identity.uid
      );

      identityRef.current = identity;
      setActiveIdentity(identity);

      if (isSwitchingAccount) {
        profileRef.current = null;
        localProcessedKeysRef.current.clear();
        setProfile(null);
        setTransactions([]);
      }

      // Immediately seed from local cache if available so XP/Coins/Level appear instantaneously
      let localCachedSnapshot: Partial<GamificationProfileState> | undefined =
        profileRef.current?.uid === identity.uid ? profileRef.current : undefined;
      try {
        const cachedRaw = localStorage.getItem(`sjtutor_gamification_profile_${identity.uid}`);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as Partial<GamificationProfileState>;
          localCachedSnapshot = localCachedSnapshot
            ? buildMergedProfileFromSnapshot(identity, cached, localCachedSnapshot as GamificationProfileState)
            : cached;
          setProfile((prev) =>
            buildMergedProfileFromSnapshot(
              identity,
              cached,
              prev?.uid === identity.uid ? prev : null
            )
          );
        }
      } catch {
        // ignore storage parse error
      }

      setIsLoading(true);
      try {
        // Hydrate immediately from Firestore in parallel so fresh/other devices see LVL 3 right away
        const firestoreSnapPromise = readFirestoreGamificationSnapshot(identity.uid).then((snap) => {
          if (snap && identityRef.current?.uid === identity.uid) {
            setProfile((prev) =>
              buildMergedProfileFromSnapshot(
                identity,
                snap,
                prev?.uid === identity.uid ? prev : null
              )
            );
          }
          return snap;
        });

        const [res, firestoreSnap, firestoreTxs, firestoreRedemptions] = await Promise.all([
          syncGamificationProfile({
            ...identity,
            localSnapshot: localCachedSnapshot,
          }),
          firestoreSnapPromise,
          readFirestoreGamificationTransactions(identity.uid, 30),
          readFirestoreRewardRedemptions(identity.uid, 60),
        ]);

        // Discard stale response if user signed out or switched accounts mid-request
        if (identityRef.current?.uid !== identity.uid) return;

        const mergedProfileInput: Partial<GamificationProfileState> = {
          ...res.profile,
          redemptions:
            firestoreRedemptions.length > 0
              ? Array.from(
                  new Map(
                    [...(res.profile?.redemptions || []), ...firestoreRedemptions].map((r) => [r.id, r])
                  ).values()
                ).sort((a, b) => b.redeemedAt - a.redeemedAt)
              : res.profile?.redemptions,
        };
        const finalMerged = buildMergedProfileFromSnapshot(
          identity,
          mergedProfileInput,
          profileRef.current?.uid === identity.uid ? profileRef.current : null
        );
        profileRef.current = finalMerged;
        setProfile(finalMerged);

        // If merged profile is strictly ahead of what Firestore had, push it up so every logged-in device gets it immediately
        const remoteXpEarned = Number(firestoreSnap?.totalXpEarned || firestoreSnap?.totalXP || 0);
        const remoteLevel = Number(firestoreSnap?.currentLevel || 1);
        const remoteCoinsEarned = Number(firestoreSnap?.totalCoinsEarned || firestoreSnap?.availableCoins || 0);
        const remoteAchCount = Array.isArray(firestoreSnap?.achievements) ? firestoreSnap.achievements.length : 0;
        if (
          finalMerged.totalXpEarned > remoteXpEarned ||
          finalMerged.currentLevel > remoteLevel ||
          finalMerged.totalCoinsEarned > remoteCoinsEarned ||
          finalMerged.achievements.length > remoteAchCount
        ) {
          void saveGamificationStateToFirestore(finalMerged);
        }

        const txMap = new Map<string, GamificationTransaction>();
        [...(res.transactions || []), ...firestoreTxs].forEach((t) => {
          if (t?.id) txMap.set(t.id, t);
        });
        setTransactions(
          Array.from(txMap.values())
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            .slice(0, 40)
        );
        if (res.config) setConfig(res.config);
        if (res.achievementsCatalog) setAchievementsCatalog(res.achievementsCatalog);
        if (res.cosmeticsCatalog) setCosmeticsCatalog(res.cosmeticsCatalog);
      } catch (err) {
        if (identityRef.current?.uid !== identity.uid) return;
        console.warn('[GamificationContext] Server sync failed, hydrating directly from Firestore:', err);
        const [firestoreSnap, firestoreTxs, firestoreRedemptions] = await Promise.all([
          readFirestoreGamificationSnapshot(identity.uid),
          readFirestoreGamificationTransactions(identity.uid, 30),
          readFirestoreRewardRedemptions(identity.uid, 60),
        ]);
        if (identityRef.current?.uid !== identity.uid) return;
        const mergedSnap = firestoreSnap
          ? {
              ...firestoreSnap,
              redemptions:
                firestoreRedemptions.length > 0
                  ? Array.from(
                      new Map(
                        [...(firestoreSnap.redemptions || []), ...firestoreRedemptions].map((r) => [
                          r.id,
                          r,
                        ])
                      ).values()
                    ).sort((a, b) => b.redeemedAt - a.redeemedAt)
                  : firestoreSnap.redemptions,
            }
          : firestoreSnap;
        const fallbackMerged = buildMergedProfileFromSnapshot(
          identity,
          mergedSnap,
          profileRef.current?.uid === identity.uid
            ? profileRef.current
            : (localCachedSnapshot as GamificationProfileState | null)
        );
        profileRef.current = fallbackMerged;
        setProfile(fallbackMerged);

        // Push local higher progress up to Firestore even when API server is restarting
        const remoteXpEarned = Number(firestoreSnap?.totalXpEarned || firestoreSnap?.totalXP || 0);
        const remoteLevel = Number(firestoreSnap?.currentLevel || 1);
        if (
          fallbackMerged.totalXpEarned > remoteXpEarned ||
          fallbackMerged.currentLevel > remoteLevel
        ) {
          void saveGamificationStateToFirestore(fallbackMerged);
        }

        if (firestoreTxs.length > 0) {
          setTransactions(firestoreTxs);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [buildMergedProfileFromSnapshot]
  );

  const refreshProfile = useCallback(async () => {
    if (!identityRef.current?.uid) return;
    await syncStudentIdentity(identityRef.current);
  }, [syncStudentIdentity]);

  // Real-time Firestore listener so XP, Coins, Missions & AI Daily Tasks sync live between Mobile & Desktop
  const activeUid = activeIdentity?.uid || null;
  useEffect(() => {
    if (!activeUid) return;
    const unsubscribe = subscribeToGamificationProfile(activeUid, (remoteSnap) => {
      if (identityRef.current?.uid !== activeUid) return;
      const currentIdentity = identityRef.current || { uid: activeUid };
      setProfile((prev) => {
        const safePrev = prev?.uid === activeUid ? prev : null;
        const merged = buildMergedProfileFromSnapshot(currentIdentity, remoteSnap, safePrev);
        // Preserve cosmetic coin spend if Firestore has a strictly newer updatedAt with same/higher XP
        if (
          typeof remoteSnap.availableCoins === 'number' &&
          typeof remoteSnap.updatedAt === 'number' &&
          safePrev &&
          remoteSnap.updatedAt > (safePrev.updatedAt || 0) &&
          (remoteSnap.ownedCosmetics?.length || 0) > (safePrev.ownedCosmetics?.length || 0)
        ) {
          merged.availableCoins = Math.max(0, Math.floor(remoteSnap.availableCoins));
        }
        return merged;
      });
    });
    return () => unsubscribe();
  }, [activeUid, buildMergedProfileFromSnapshot]);

  // Automatically hydrate and cleanly switch/teardown listeners on Firebase Auth & SJ Tutor session changes
  useEffect(() => {
    if (!auth) return;

    const readActiveSjSession = (): StudentIdentitySyncInput | null => {
      try {
        const raw = localStorage.getItem('sjtutor_authenticated_user');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        const uid = parsed?.uid || parsed?.sjTutorId;
        if (!uid) return null;
        return {
          uid: String(uid),
          displayName: parsed.displayName || parsed.name || undefined,
          grade: parsed.grade || parsed.classGrade || undefined,
          board: parsed.board || undefined,
        };
      } catch {
        return null;
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const existing = identityRef.current;
        const isSameUser = existing?.uid === firebaseUser.uid;
        void syncStudentIdentity({
          uid: firebaseUser.uid,
          displayName: (isSameUser ? existing?.displayName : undefined) || firebaseUser.displayName || undefined,
          grade: isSameUser ? existing?.grade : undefined,
          board: isSameUser ? existing?.board : undefined,
        });
      } else {
        const sjSession = readActiveSjSession();
        if (sjSession?.uid) {
          if (identityRef.current?.uid !== sjSession.uid) {
            void syncStudentIdentity(sjSession);
          }
        } else {
          clearStudentIdentity();
        }
      }
    });

    const handleAuthChanged = () => {
      if (auth.currentUser) {
        if (identityRef.current?.uid !== auth.currentUser.uid) {
          void syncStudentIdentity({
            uid: auth.currentUser.uid,
            displayName: auth.currentUser.displayName || undefined,
          });
        }
        return;
      }
      const sjSession = readActiveSjSession();
      if (sjSession?.uid) {
        if (identityRef.current?.uid !== sjSession.uid) {
          void syncStudentIdentity(sjSession);
        }
      } else {
        clearStudentIdentity();
      }
    };

    window.addEventListener('sjtutor_auth_changed', handleAuthChanged);
    return () => {
      unsubscribe();
      window.removeEventListener('sjtutor_auth_changed', handleAuthChanged);
    };
  }, [syncStudentIdentity, clearStudentIdentity]);

  const recordLearningEvent = useCallback(
    async (opts: RecordLearningEventOptions): Promise<ClientLearningEventResponse | null> => {
      // Strictly enforce Quiz-Completion-Only XP & Coins policy
      if (opts.activityType !== 'quiz_complete') {
        return null;
      }

      const uid = opts.uid || identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) return null;

      const totalQ = Math.max(0, Math.floor(Number(opts.totalQuestions || 0)));
      const answeredQ =
        opts.answeredQuestions !== undefined
          ? Math.max(0, Math.floor(Number(opts.answeredQuestions)))
          : totalQ;

      if (totalQ < 1 || answeredQ < totalQ) {
        const cur = profileRef.current;
        return cur
          ? {
              success: true,
              antiFarmBlocked: true,
              message: `Answer all ${totalQ} quiz questions to earn XP and Coins.`,
              xpAwarded: 0,
              coinsAwarded: 0,
              leveledUp: false,
              previousLevel: cur.currentLevel,
              newLevel: cur.currentLevel,
              newRank: cur.currentRank,
              unlockedAchievements: [],
              completedMissions: [],
              profile: cur,
            }
          : null;
      }

      if (!identityRef.current || identityRef.current.uid !== uid) {
        const hydratedIdentity: StudentIdentitySyncInput = {
          uid,
          displayName: opts.displayName || identityRef.current?.displayName || auth?.currentUser?.displayName || undefined,
          grade: opts.grade || identityRef.current?.grade,
          board: opts.board || identityRef.current?.board,
        };
        identityRef.current = hydratedIdentity;
        setActiveIdentity(hydratedIdentity);
      }

      try {
        const res = await submitLearningEvent({
          ...opts,
          uid,
          displayName: opts.displayName || identityRef.current?.displayName || auth?.currentUser?.displayName || undefined,
          grade: opts.grade || identityRef.current?.grade,
          board: opts.board || identityRef.current?.board,
          existingSnapshot: profileRef.current || undefined,
        });

        if (res.profile) {
          const currentIdentity = identityRef.current || { uid };
          setProfile((prev) => {
            const merged = buildMergedProfileFromSnapshot(currentIdentity, res.profile, prev);
            profileRef.current = merged;
            return merged;
          });
        }
        if (res.transaction) {
          setTransactions((prev) => [
            res.transaction!,
            ...prev.filter((t) => t.id !== res.transaction!.id),
          ].slice(0, 40));
        }

        if (!opts.silent && !res.duplicate && !res.antiFarmBlocked) {
          if (res.xpAwarded > 0 || res.coinsAwarded > 0) {
            enqueueToast({
              kind: 'xp',
              title: res.transaction?.title || 'Quiz Completed',
              subtitle: res.message,
              xpDelta: res.xpAwarded,
              coinsDelta: res.coinsAwarded,
            });
          }

          if (res.completedMissions && res.completedMissions.length > 0) {
            res.completedMissions.forEach((m: MissionProgressItem) => {
              enqueueToast({
                kind: 'mission',
                title: `Mission Completed: ${m.title}`,
                subtitle: `+${m.xpReward} XP & +${m.coinReward} Coins earned`,
                xpDelta: m.xpReward,
                coinsDelta: m.coinReward,
              });
            });
          }

          if (res.unlockedAchievements && res.unlockedAchievements.length > 0) {
            res.unlockedAchievements.forEach((ach: UnlockedAchievementRecord) => {
              enqueueToast({
                kind: 'achievement',
                title: `Achievement Unlocked: ${ach.title}`,
                subtitle: `${ach.rarity} Badge • ${ach.description}`,
              });
            });
          }

          if (res.leveledUp) {
            const levelPayload: LevelUpBannerState = {
              previousLevel: res.previousLevel,
              newLevel: res.newLevel,
              newRank: res.newRank,
            };
            if (quizActiveRef.current) {
              queuedLevelUpRef.current = levelPayload;
            } else {
              setLevelUpModal(levelPayload);
              if (!prefersReducedMotion()) {
                confetti({
                  particleCount: 55,
                  spread: 65,
                  origin: { y: 0.65 },
                  disableForReducedMotion: true,
                });
              }
            }
          }
        }

        return res;
      } catch (err) {
        console.warn('[GamificationContext] Server event failed, saving directly to Firestore:', err);

        // Durable Firestore fallback so quiz XP & Coins always persist and sync across devices
        const dedupeKey = `${uid}::${opts.idempotencyKey}`;
        if (localProcessedKeysRef.current.has(dedupeKey)) {
          const cur = profileRef.current;
          return cur
            ? {
                success: true,
                duplicate: true,
                message: 'Quiz reward already recorded.',
                xpAwarded: 0,
                coinsAwarded: 0,
                leveledUp: false,
                previousLevel: cur.currentLevel,
                newLevel: cur.currentLevel,
                newRank: cur.currentRank,
                unlockedAchievements: [],
                completedMissions: [],
                profile: cur,
              }
            : null;
        }
        localProcessedKeysRef.current.add(dedupeKey);

        const currentIdentity = identityRef.current || { uid };
        const remoteSnap = await readFirestoreGamificationSnapshot(uid);
        const baseProfile = buildMergedProfileFromSnapshot(
          currentIdentity,
          remoteSnap,
          profileRef.current
        );
        const dateKey = getLocalDateKey();

        const correctQ = Math.min(totalQ, Math.max(0, Math.floor(Number(opts.correctAnswers || 0))));
        const accuracyPercent = Math.round((correctQ / totalQ) * 100);
        const subject = opts.subject || 'General';
        const subLower = subject.toLowerCase();

        let xpAwarded = config.quizCompleteXp || 15;
        let coinsAwarded = config.quizCompleteCoins || 5;
        if (accuracyPercent === 100 && totalQ >= 3) {
          xpAwarded += config.quizAccuracy100BonusXp || 25;
          coinsAwarded += config.quizAccuracy100BonusCoins || 10;
        } else if (accuracyPercent >= 80 && totalQ >= 3) {
          xpAwarded += config.quizAccuracy80BonusXp || 15;
          coinsAwarded += config.quizAccuracy80BonusCoins || 5;
        }
        const now = Date.now();
        const doubleXpApplied = Boolean(
          baseProfile.activeDoubleXpUntil && baseProfile.activeDoubleXpUntil > now
        );
        if (doubleXpApplied) {
          xpAwarded = xpAwarded * 2;
        }
        const title = `${subject} Quiz (${correctQ}/${totalQ} · ${accuracyPercent}%${doubleXpApplied ? ' · 2× XP' : ''})`;

        const updatedCompletedAi: Record<string, string[]> = { ...(baseProfile.completedAiTasks || {}) };
        if (opts.goalId) {
          const prevList = Array.isArray(updatedCompletedAi[dateKey]) ? updatedCompletedAi[dateKey] : [];
          if (!prevList.includes(opts.goalId)) {
            updatedCompletedAi[dateKey] = [...prevList, opts.goalId].slice(-20);
          }
        }

        const isMath =
          subLower.includes('math') || subLower.includes('algebra') || subLower.includes('calc') || subLower.includes('geom');
        const isScience =
          subLower.includes('science') || subLower.includes('phys') || subLower.includes('chem') || subLower.includes('bio');

        const completedMissions: MissionProgressItem[] = [];
        let missionBonusXp = 0;
        let missionBonusCoins = 0;
        const nextMissions = baseProfile.missions.map((m) => {
          if (m.completed) return m;
          let delta = 0;
          if (m.targetType === 'quiz_complete') delta = 1;
          else if (m.targetType === 'practice_questions') delta = totalQ;
          else if (m.targetType === 'math_questions' && isMath) delta = totalQ;
          else if (m.targetType === 'science_quiz' && isScience) delta = 1;
          else if (m.targetType === 'high_accuracy_quiz' && accuracyPercent >= 80) delta = 1;
          if (delta <= 0) return m;
          const nextCount = Math.min(m.targetCount, m.currentCount + delta);
          const nowComplete = nextCount >= m.targetCount;
          const updated: MissionProgressItem = {
            ...m,
            currentCount: nextCount,
            completed: nowComplete,
            rewardClaimed: nowComplete ? true : m.rewardClaimed,
          };
          if (nowComplete && !m.rewardClaimed) {
            missionBonusXp += m.xpReward;
            missionBonusCoins += m.coinReward;
            completedMissions.push(updated);
          }
          return updated;
        });

        const totalXpDelta = xpAwarded + missionBonusXp;
        const totalCoinsDelta = coinsAwarded + missionBonusCoins;
        const previousLevel = baseProfile.currentLevel;
        const nextTotalXP = baseProfile.totalXP + totalXpDelta;
        const nextTotalXpEarned =
          Math.max(
            baseProfile.totalXpEarned || 0,
            baseProfile.totalXP + (baseProfile.totalXpSpent || 0)
          ) + totalXpDelta;
        const nextCoins = baseProfile.availableCoins + totalCoinsDelta;
        const nextTotalEarned =
          Math.max(
            baseProfile.totalCoinsEarned || 0,
            baseProfile.availableCoins + (baseProfile.totalCoinsRedeemed || 0)
          ) + totalCoinsDelta;
        const nextLevelInfo = calculateLevelProgress(nextTotalXpEarned);

        const nextProfile: GamificationProfileState = {
          ...baseProfile,
          totalXP: nextTotalXP,
          totalXpEarned: nextTotalXpEarned,
          availableCoins: nextCoins,
          totalCoinsEarned: nextTotalEarned,
          currentLevel: nextLevelInfo.level,
          currentRank: nextLevelInfo.rank,
          lastStudyDate: dateKey,
          totalQuizzesCompleted: baseProfile.totalQuizzesCompleted + 1,
          totalGamesPlayed: baseProfile.totalGamesPlayed + 1,
          totalPracticeQuestionsSolved: baseProfile.totalPracticeQuestionsSolved + totalQ,
          totalMathQuestionsSolved: isMath
            ? baseProfile.totalMathQuestionsSolved + totalQ
            : baseProfile.totalMathQuestionsSolved,
          totalScienceQuizzesCompleted: isScience
            ? baseProfile.totalScienceQuizzesCompleted + 1
            : baseProfile.totalScienceQuizzesCompleted,
          missions: nextMissions,
          completedAiTasks: updatedCompletedAi,
          updatedAt: now,
        };

        const tx: GamificationTransaction = {
          id: `tx_${now}_${Math.random().toString(36).slice(2, 7)}`,
          idempotencyKey: opts.idempotencyKey,
          uid,
          activityType: 'quiz_complete',
          title,
          subject,
          chapter: opts.chapter,
          xpDelta: totalXpDelta,
          coinsDelta: totalCoinsDelta,
          createdAt: now,
          verified: true,
        };

        profileRef.current = nextProfile;
        setProfile(nextProfile);
        setTransactions((prev) => [tx, ...prev].slice(0, 40));
        await saveGamificationStateToFirestore(nextProfile, tx, [], completedMissions);

        if (!opts.silent) {
          enqueueToast({
            kind: 'xp',
            title,
            subtitle: 'Quiz XP & Coins saved to your account!',
            xpDelta: totalXpDelta,
            coinsDelta: totalCoinsDelta,
          });
        }

        return {
          success: true,
          message: `Earned +${totalXpDelta} XP and +${totalCoinsDelta} Coins`,
          xpAwarded: totalXpDelta,
          coinsAwarded: totalCoinsDelta,
          leveledUp: nextLevelInfo.level > previousLevel,
          previousLevel,
          newLevel: nextLevelInfo.level,
          newRank: nextLevelInfo.rank,
          unlockedAchievements: [],
          completedMissions,
          transaction: tx,
          profile: nextProfile,
        };
      }
    },
    [buildMergedProfileFromSnapshot, config, enqueueToast]
  );

  const purchaseCosmetic = useCallback(
    async (itemId: string): Promise<{ success: boolean; message: string }> => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) return { success: false, message: 'Please sign in to unlock items.' };
      try {
        const res = await purchaseCosmeticItem(uid, itemId);
        setProfile(res.profile);
        enqueueToast({
          kind: 'info',
          title: `Unlocked ${res.item.name}`,
          subtitle: 'You can equip it anytime from your Profile.',
        });
        return { success: true, message: `Unlocked ${res.item.name}!` };
      } catch (err: any) {
        return { success: false, message: err?.message || 'Unable to unlock item.' };
      }
    },
    [enqueueToast]
  );

  const equipCosmetic = useCallback(
    async (category: CosmeticCategory, itemId: string | null) => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) return;
      const res = await equipCosmeticItem(uid, category, itemId);
      setProfile(res.profile);
    },
    []
  );

  const redeemReward = useCallback(
    async (
      rewardId: string,
      paymentMethod: RewardPaymentMethod = 'coins'
    ): Promise<ClientRewardRedemptionResponse> => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) {
        throw new Error('Please sign in to redeem SJ Rewards.');
      }
      const idempotencyKey = `redeem_${uid}_${rewardId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await redeemStoreRewardItem(
        uid,
        rewardId,
        idempotencyKey,
        profileRef.current || undefined,
        paymentMethod
      );
      if (res.profile) {
        profileRef.current = res.profile;
        setProfile(res.profile);
      }
      if (res.transaction) {
        setTransactions((prev) => [
          res.transaction!,
          ...prev.filter((t) => t.id !== res.transaction!.id),
        ].slice(0, 40));
      }
      return res;
    },
    []
  );

  const equipReward = useCallback(
    async (slot: RewardSlot, rewardId: string | null, avatarVariant?: string) => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) throw new Error('Please sign in to customize your rewards.');
      const res = await equipStoreRewardItem(
        uid,
        slot,
        rewardId,
        avatarVariant,
        profileRef.current || undefined
      );
      if (res.profile) {
        profileRef.current = res.profile;
        setProfile(res.profile);
      }
    },
    []
  );

  const activateReward = useCallback(
    async (
      inventoryItemId: string
    ): Promise<{ success: boolean; message: string; expiresAt?: number }> => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) throw new Error('Please sign in to activate boosters.');
      const res = await activateConsumableRewardItem(
        uid,
        inventoryItemId,
        profileRef.current || undefined
      );
      if (res.profile) {
        profileRef.current = res.profile;
        setProfile(res.profile);
      }
      enqueueToast({
        kind: 'xp',
        title: 'Double XP Booster Activated!',
        subtitle: res.message,
      });
      return { success: res.success, message: res.message, expiresAt: res.expiresAt };
    },
    [enqueueToast]
  );

  const setLeaderboardOptOut = useCallback(async (optOut: boolean) => {
    const uid = identityRef.current?.uid || auth?.currentUser?.uid;
    if (!uid) return;
    const res = await updateLeaderboardPrivacy(uid, optOut);
    setProfile(res.profile);
  }, []);

  const fetchLeaderboard = useCallback(
    async (params: {
      type: 'class' | 'subject' | 'weekly' | 'monthly' | 'friends';
      classNumber?: StudentClassNumber;
      board?: string;
      subject?: string;
      friendUids?: string[];
    }) => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      return fetchGamificationLeaderboard({ ...params, uid });
    },
    []
  );

  const levelInfo = useMemo(
    () => calculateLevelProgress(Math.max(profile?.totalXpEarned || 0, profile?.totalXP || 0)),
    [profile?.totalXpEarned, profile?.totalXP]
  );

  const adaptiveProfile = useMemo(
    () =>
      getClassAdaptiveProfile(
        String(activeIdentity?.grade || profile?.classNumber || '10'),
        activeIdentity?.board || profile?.board || 'CBSE'
      ),
    [activeIdentity?.grade, activeIdentity?.board, profile?.classNumber, profile?.board]
  );

  const doubleXpExpiresAt = Number(profile?.activeDoubleXpUntil || 0);
  const isDoubleXpActive = doubleXpExpiresAt > Date.now();

  const value = useMemo<GamificationContextValue>(
    () => ({
      profile,
      levelInfo,
      adaptiveProfile,
      transactions,
      config,
      achievementsCatalog,
      cosmeticsCatalog,
      rewardsCatalog: STORE_REWARDS_CATALOG,
      isDoubleXpActive,
      doubleXpExpiresAt,
      isLoading,
      isQuizOrExamActive,
      setQuizOrExamActive,
      syncStudentIdentity,
      clearStudentIdentity,
      refreshProfile,
      recordLearningEvent,
      purchaseCosmetic,
      equipCosmetic,
      redeemReward,
      equipReward,
      activateReward,
      setLeaderboardOptOut,
      fetchLeaderboard,
    }),
    [
      profile,
      levelInfo,
      adaptiveProfile,
      transactions,
      config,
      achievementsCatalog,
      cosmeticsCatalog,
      isDoubleXpActive,
      doubleXpExpiresAt,
      isLoading,
      isQuizOrExamActive,
      syncStudentIdentity,
      clearStudentIdentity,
      refreshProfile,
      recordLearningEvent,
      purchaseCosmetic,
      equipCosmetic,
      redeemReward,
      equipReward,
      activateReward,
      setLeaderboardOptOut,
      fetchLeaderboard,
    ]
  );

  return (
    <GamificationContext.Provider value={value}>
      {children}

      {/* Non-blocking Celebration Toasts (pointer-events-none wrapper, never interrupts quizzes) */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-16 right-3 sm:top-20 sm:right-5 z-[80] flex flex-col gap-2.5 w-[calc(100vw-1.5rem)] max-w-xs sm:max-w-sm"
      >
        <AnimatePresence>
          {visibleToasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.22 }}
              className="pointer-events-auto rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl px-3.5 py-3 flex items-start gap-3"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  toast.kind === 'achievement'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                    : toast.kind === 'mission'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                }`}
              >
                {toast.kind === 'achievement' ? (
                  <Trophy className="w-4.5 h-4.5" />
                ) : toast.kind === 'mission' ? (
                  <Target className="w-4.5 h-4.5" />
                ) : (
                  <Sparkles className="w-4.5 h-4.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug truncate">
                  {toast.title}
                </p>
                {toast.subtitle && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                    {toast.subtitle}
                  </p>
                )}
                {(toast.xpDelta || toast.coinsDelta) ? (
                  <div className="flex items-center gap-2.5 mt-1.5 font-mono tabular-nums text-[11px] font-bold">
                    {toast.xpDelta ? (
                      <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                        <TrendingUp className="w-3 h-3" />+{toast.xpDelta} XP
                      </span>
                    ) : null}
                    {toast.coinsDelta ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                        <Coins className="w-3 h-3" />+{toast.coinsDelta} Coins
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() =>
                  setVisibleToasts((prev) => prev.filter((item) => item.id !== toast.id))
                }
                aria-label="Dismiss notification"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Level-Up Celebration Modal */}
      <AnimatePresence>
        {levelUpModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setLevelUpModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.24 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 text-center relative overflow-hidden"
            >
              <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-amber-500 text-white flex items-center justify-center shadow-lg mb-4">
                <Award className="w-7 h-7" />
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Level Up Achieved
              </p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
                Level {levelUpModal.newLevel}
              </h3>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mt-1">
                Rank: <span className="text-slate-900 dark:text-white">{levelUpModal.newRank}</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 leading-relaxed">
                Your consistent study sessions, quizzes, and revisions moved you up from Level{' '}
                {levelUpModal.previousLevel}. Keep building your academic mastery.
              </p>
              <button
                type="button"
                onClick={() => setLevelUpModal(null)}
                className="mt-5 w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition-colors"
              >
                Continue Learning
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </GamificationContext.Provider>
  );
};
