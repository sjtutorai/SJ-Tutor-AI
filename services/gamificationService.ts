import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebaseConfig';
import {
  AchievementDefinition,
  AdminAuditEntry,
  ClassAdaptiveProfile,
  CosmeticCategory,
  CosmeticItem,
  GamificationActivityType,
  GamificationLeaderboardEntry,
  GamificationProfileState,
  GamificationTransaction,
  getLocalDateKey,
  getLocalWeekKey,
  MissionProgressItem,
  RewardRuleConfig,
  StudentClassNumber,
  UnlockedAchievementRecord,
} from '../shared/gamificationConfig';
import {
  EXCLUSIVE_AVATAR_VARIANTS,
  getRewardXpCost,
  getStoreRewardById,
  isRewardCurrentlyAvailable,
  RewardPaymentMethod,
  RewardRedemptionRecord,
  RewardSlot,
  StudentInventoryItem,
} from '../shared/rewardsCatalog';

export interface ClientLearningEventInput {
  uid: string;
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
  existingSnapshot?: Partial<GamificationProfileState>;
}

export interface ClientLearningEventResponse {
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

export interface ClientRewardRedemptionResponse {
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

export interface SyncProfileResponse {
  success: boolean;
  profile: GamificationProfileState;
  transactions: GamificationTransaction[];
  config: RewardRuleConfig;
  achievementsCatalog: AchievementDefinition[];
  cosmeticsCatalog: CosmeticItem[];
  adaptiveMode: ClassAdaptiveProfile;
}

export interface AdaptiveRecommendationItem {
  title: string;
  subject: string;
  chapter: string;
  mode: 'QUIZ' | 'SUMMARY' | 'TUTOR';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  reason: string;
}

export interface AIDailyTaskItem {
  id: string;
  title: string;
  description: string;
  subject: string;
  chapter: string;
  mode: 'QUIZ' | 'SUMMARY' | 'TUTOR' | 'HOMEWORK' | 'NOTES' | 'TIMER';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  xpReward: number;
  coinReward: number;
  completed?: boolean;
}

export interface AdminGamificationOverview {
  config: RewardRuleConfig;
  achievements: AchievementDefinition[];
  stats: {
    totalStudents: number;
    totalXpDistributed: number;
    totalQuizzesCompleted: number;
    totalChaptersCompleted: number;
    totalTutorSessions: number;
    totalRevisionsCompleted: number;
    classDistribution: Record<number, number>;
  };
  fraudAlerts: Array<{
    id: string;
    uid: string;
    displayName: string;
    activityType: string;
    reason: string;
    createdAt: number;
  }>;
  auditLogs: AdminAuditEntry[];
}

async function getAuthHeaders(targetUid?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const user = auth?.currentUser;
    const isAdminUser = user?.email?.toLowerCase() === 'sjtutorai@gmail.com';
    // Only attach Firebase ID token if it matches targetUid (or admin), preventing UID hijacking on linked SJ Tutor ID sessions
    if (user && (!targetUid || user.uid === targetUid || isAdminUser)) {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Non-blocking fallback for native SJ ID sessions
  }
  return headers;
}

async function apiJsonRequest<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; targetUid?: string } = {}
): Promise<T> {
  const headers = await getAuthHeaders(options.targetUid);
  const method = options.method || 'GET';

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      if (!contentType.includes('application/json')) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        throw new Error('Gamification server is restarting. Please try again in a moment.');
      }

      const data = JSON.parse(rawText);
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || data?.message || `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt === 0 && lastError.message.toLowerCase().includes('fetch')) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      break;
    }
  }
  throw lastError || new Error('Gamification service temporarily unavailable.');
}

function canSyncWithFirestore(uid: string): boolean {
  if (!db || !uid || !/^[a-zA-Z0-9_\-.@:]{4,128}$/.test(uid)) return false;
  // Firebase Auth owner, admin, OR native SJ Tutor ID session (where auth.currentUser is null)
  if (auth?.currentUser?.uid) {
    return (
      auth.currentUser.uid === uid ||
      auth.currentUser.email?.toLowerCase() === 'sjtutorai@gmail.com'
    );
  }
  return true;
}

function extractUserDocGamificationFields(
  userData: Record<string, any> | undefined
): Partial<GamificationProfileState> | undefined {
  if (!userData) return undefined;
  const hasAny =
    typeof userData.totalXP === 'number' ||
    typeof userData.totalXpEarned === 'number' ||
    typeof userData.totalXpSpent === 'number' ||
    typeof userData.availableCoins === 'number' ||
    typeof userData.totalCoinsEarned === 'number' ||
    typeof userData.totalCoinsRedeemed === 'number' ||
    typeof userData.currentLevel === 'number' ||
    (Array.isArray(userData.achievements) && userData.achievements.length > 0) ||
    (userData.completedAiTasks && typeof userData.completedAiTasks === 'object');
  if (!hasAny) return undefined;
  return {
    totalXP: typeof userData.totalXP === 'number' ? Math.max(0, Math.floor(userData.totalXP)) : undefined,
    totalXpEarned:
      typeof userData.totalXpEarned === 'number'
        ? Math.max(0, Math.floor(userData.totalXpEarned))
        : undefined,
    totalXpSpent:
      typeof userData.totalXpSpent === 'number'
        ? Math.max(0, Math.floor(userData.totalXpSpent))
        : undefined,
    availableCoins:
      typeof userData.availableCoins === 'number'
        ? Math.max(0, Math.floor(userData.availableCoins))
        : undefined,
    totalCoinsEarned:
      typeof userData.totalCoinsEarned === 'number'
        ? Math.max(0, Math.floor(userData.totalCoinsEarned))
        : undefined,
    totalCoinsRedeemed:
      typeof userData.totalCoinsRedeemed === 'number'
        ? Math.max(0, Math.floor(userData.totalCoinsRedeemed))
        : undefined,
    currentLevel:
      typeof userData.currentLevel === 'number'
        ? Math.max(1, Math.floor(userData.currentLevel))
        : undefined,
    currentRank: typeof userData.currentRank === 'string' ? userData.currentRank : undefined,
    currentStreak:
      typeof userData.currentStreak === 'number'
        ? Math.max(0, Math.floor(userData.currentStreak))
        : undefined,
    longestStreak:
      typeof userData.longestStreak === 'number'
        ? Math.max(0, Math.floor(userData.longestStreak))
        : undefined,
    totalQuizzesCompleted:
      typeof userData.totalQuizzesCompleted === 'number'
        ? Math.max(0, Math.floor(userData.totalQuizzesCompleted))
        : undefined,
    achievements: Array.isArray(userData.achievements) ? userData.achievements : undefined,
    inventory: Array.isArray(userData.inventory) ? userData.inventory : undefined,
    equippedCosmetics:
      userData.equippedCosmetics && typeof userData.equippedCosmetics === 'object'
        ? userData.equippedCosmetics
        : undefined,
    ownedCosmetics: Array.isArray(userData.ownedCosmetics) ? userData.ownedCosmetics : undefined,
    equippedRewards:
      userData.equippedRewards && typeof userData.equippedRewards === 'object'
        ? userData.equippedRewards
        : undefined,
    selectedAvatarVariant:
      typeof userData.selectedAvatarVariant === 'string'
        ? userData.selectedAvatarVariant
        : undefined,
    activeDoubleXpUntil:
      typeof userData.activeDoubleXpUntil === 'number'
        ? userData.activeDoubleXpUntil
        : undefined,
    completedAiTasks:
      userData.completedAiTasks && typeof userData.completedAiTasks === 'object'
        ? userData.completedAiTasks
        : undefined,
    updatedAt:
      typeof userData.gamificationUpdatedAt === 'number'
        ? userData.gamificationUpdatedAt
        : undefined,
  };
}

/**
 * Loads existing Firestore gamification snapshot from both gamification/{uid} and users/{uid}
 * so progress survives server restarts and stays synchronized across mobile, tablet, and desktop devices.
 */
export async function readFirestoreGamificationSnapshot(
  uid: string
): Promise<Partial<GamificationProfileState> | undefined> {
  if (!db || !uid || !/^[a-zA-Z0-9_\-.@:]{4,128}$/.test(uid)) return undefined;
  const [gamifRes, userRes] = await Promise.allSettled([
    canSyncWithFirestore(uid) ? getDoc(doc(db, 'gamification', uid)) : Promise.resolve(null),
    getDoc(doc(db, 'users', uid)),
  ]);

  const gamifData =
    gamifRes.status === 'fulfilled' && gamifRes.value && gamifRes.value.exists()
      ? (gamifRes.value.data() as Partial<GamificationProfileState>)
      : undefined;
  const userSummary =
    userRes.status === 'fulfilled' && userRes.value && userRes.value.exists()
      ? extractUserDocGamificationFields(userRes.value.data() as Record<string, any>)
      : undefined;

  return pickHigherSnapshot(gamifData, userSummary);
}

/**
 * Loads recent verified XP & Coin transactions from Firestore so the Activity Log stays synced across devices.
 */
export async function readFirestoreGamificationTransactions(
  uid: string,
  maxItems = 30
): Promise<GamificationTransaction[]> {
  if (!db || !canSyncWithFirestore(uid)) return [];
  try {
    const q = query(
      collection(db, 'gamification', uid, 'transactions'),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as GamificationTransaction)
      .filter((t) => Boolean(t && t.id));
  } catch {
    return [];
  }
}

/**
 * Real-time Firestore listener on both gamification/{uid} and users/{uid} so XP, Coins, Level,
 * Missions, and claimed AI Daily Tasks sync live across Mobile, Tablet, and Desktop.
 */
export function subscribeToGamificationProfile(
  uid: string,
  onUpdate: (snapshot: Partial<GamificationProfileState>) => void
): Unsubscribe {
  if (!db || !uid || !/^[a-zA-Z0-9_\-.@:]{4,128}$/.test(uid)) {
    return () => {};
  }
  const unsubs: Unsubscribe[] = [];

  if (canSyncWithFirestore(uid)) {
    const ref = doc(db, 'gamification', uid);
    unsubs.push(
      onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            onUpdate(snap.data() as Partial<GamificationProfileState>);
          }
        },
        (error) => {
          // Ignore teardown permission race when Firebase Auth has just switched to another account
          if (!canSyncWithFirestore(uid)) {
            return;
          }
          try {
            handleFirestoreError(error, OperationType.GET, `gamification/${uid}`);
          } catch {
            // Non-fatal in UI; users/{uid} mirror and server sync continue working
          }
        }
      )
    );
  }

  // Also listen to users/{uid} mirror so cross-device XP/Coins/completedAiTasks always propagate
  const userRef = doc(db, 'users', uid);
  unsubs.push(
    onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const summary = extractUserDocGamificationFields(snap.data() as Record<string, any>);
          if (summary) onUpdate(summary);
        }
      },
      () => {
        // Non-fatal mirror listener
      }
    )
  );

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {
        // ignore
      }
    });
  };
}

/**
 * Mirrors verified gamification state into Firestore collections and awaits completion
 * so mobile/desktop changes are persisted durably across devices.
 */
export async function saveGamificationStateToFirestore(
  profile: GamificationProfileState,
  transaction?: GamificationTransaction,
  newAchievements?: UnlockedAchievementRecord[],
  updatedMissions?: MissionProgressItem[]
): Promise<boolean> {
  if (!db || !canSyncWithFirestore(profile.uid)) return false;

  try {
    const profileRef = doc(db, 'gamification', profile.uid);
    const totalXpSpent = Math.max(0, Math.floor(profile.totalXpSpent || 0));
    const totalXP = Math.max(0, Math.floor(profile.totalXP || 0));
    const totalXpEarned = Math.max(
      totalXP + totalXpSpent,
      Math.floor(profile.totalXpEarned || 0)
    );
    const totalCoinsRedeemed = Math.max(0, Math.floor(profile.totalCoinsRedeemed || 0));
    const availableCoins = Math.max(0, Math.floor(profile.availableCoins || 0));
    const totalCoinsEarned = Math.max(
      availableCoins + totalCoinsRedeemed,
      Math.floor(profile.totalCoinsEarned || 0)
    );
    const firestoreProfilePayload = {
      uid: profile.uid,
      displayName: profile.displayName,
      classNumber: profile.classNumber,
      board: profile.board,
      totalXP,
      totalXpEarned,
      totalXpSpent,
      availableCoins,
      totalCoinsEarned,
      totalCoinsRedeemed,
      currentLevel: Math.max(1, Math.min(100, Math.floor(profile.currentLevel || 1))),
      currentRank: String(profile.currentRank || 'Beginner').slice(0, 40),
      currentStreak: Math.max(0, Math.floor(profile.currentStreak || 0)),
      longestStreak: Math.max(0, Math.floor(profile.longestStreak || 0)),
      lastStudyDate: profile.lastStudyDate || '',
      totalGamesPlayed: Math.max(0, Math.floor(profile.totalGamesPlayed || 0)),
      totalQuizzesCompleted: Math.max(0, Math.floor(profile.totalQuizzesCompleted || 0)),
      totalChaptersCompleted: Math.max(0, Math.floor(profile.totalChaptersCompleted || 0)),
      totalTutorSessions: Math.max(0, Math.floor(profile.totalTutorSessions || 0)),
      totalRevisionsCompleted: Math.max(0, Math.floor(profile.totalRevisionsCompleted || 0)),
      totalMathQuestionsSolved: Math.max(0, Math.floor(profile.totalMathQuestionsSolved || 0)),
      totalScienceQuizzesCompleted: Math.max(0, Math.floor(profile.totalScienceQuizzesCompleted || 0)),
      totalPracticeQuestionsSolved: Math.max(0, Math.floor(profile.totalPracticeQuestionsSolved || 0)),
      totalStudyGoalsCompleted: Math.max(0, Math.floor(profile.totalStudyGoalsCompleted || 0)),
      leaderboardOptOut: Boolean(profile.leaderboardOptOut || profile.isDemoAccount),
      ...(profile.isDemoAccount ? { isDemoAccount: true } : {}),
      equippedCosmetics: profile.equippedCosmetics || {},
      ownedCosmetics: profile.ownedCosmetics || [],
      equippedRewards: profile.equippedRewards || {},
      ...(profile.selectedAvatarVariant ? { selectedAvatarVariant: profile.selectedAvatarVariant } : {}),
      inventory: (profile.inventory || []).slice(0, 100),
      redemptions: (profile.redemptions || []).slice(0, 150),
      activeDoubleXpUntil: Math.max(0, Math.floor(profile.activeDoubleXpUntil || 0)),
      achievements: profile.achievements || [],
      missions: profile.missions || [],
      completedAiTasks: profile.completedAiTasks || {},
      subjectStats: profile.subjectStats || {},
      examMockHistory: (profile.examMockHistory || []).slice(0, 30),
      updatedAt: Math.floor(profile.updatedAt || Date.now()),
    };

    const primaryWrites = await Promise.allSettled([
      setDoc(profileRef, firestoreProfilePayload, { merge: true }),
      // Mirror full Level, XP, Coins, Badges & Equipped Rewards on users/{uid} so EVERY logged-in device always sees identical progress
      setDoc(
        doc(db, 'users', profile.uid),
        {
          totalXP: firestoreProfilePayload.totalXP,
          totalXpEarned: firestoreProfilePayload.totalXpEarned,
          totalXpSpent: firestoreProfilePayload.totalXpSpent,
          availableCoins: firestoreProfilePayload.availableCoins,
          totalCoinsEarned: firestoreProfilePayload.totalCoinsEarned,
          totalCoinsRedeemed: firestoreProfilePayload.totalCoinsRedeemed,
          currentLevel: firestoreProfilePayload.currentLevel,
          currentRank: firestoreProfilePayload.currentRank,
          currentStreak: firestoreProfilePayload.currentStreak,
          longestStreak: firestoreProfilePayload.longestStreak,
          totalQuizzesCompleted: firestoreProfilePayload.totalQuizzesCompleted,
          achievements: firestoreProfilePayload.achievements,
          inventory: firestoreProfilePayload.inventory,
          equippedCosmetics: firestoreProfilePayload.equippedCosmetics,
          ownedCosmetics: firestoreProfilePayload.ownedCosmetics,
          equippedRewards: firestoreProfilePayload.equippedRewards,
          ...(firestoreProfilePayload.selectedAvatarVariant
            ? { selectedAvatarVariant: firestoreProfilePayload.selectedAvatarVariant }
            : {}),
          activeDoubleXpUntil: firestoreProfilePayload.activeDoubleXpUntil,
          completedAiTasks: firestoreProfilePayload.completedAiTasks,
          gamificationUpdatedAt: firestoreProfilePayload.updatedAt,
        },
        { merge: true }
      ),
      // Mirror structured wallet document in users/{uid}/wallet/main
      setDoc(
        doc(db, 'users', profile.uid, 'wallet', 'main'),
        {
          uid: profile.uid,
          balance: firestoreProfilePayload.availableCoins,
          totalCoinsEarned: firestoreProfilePayload.totalCoinsEarned,
          totalCoinsRedeemed: firestoreProfilePayload.totalCoinsRedeemed,
          xpBalance: firestoreProfilePayload.totalXP,
          totalXpEarned: firestoreProfilePayload.totalXpEarned,
          totalXpSpent: firestoreProfilePayload.totalXpSpent,
          updatedAt: firestoreProfilePayload.updatedAt,
        },
        { merge: true }
      ),
    ]);

    if (primaryWrites[0].status === 'rejected') {
      try {
        handleFirestoreError(primaryWrites[0].reason, OperationType.WRITE, `gamification/${profile.uid}`);
      } catch {
        // Logged structured Firestore error; users/{uid} mirror still persisted if allowed
      }
    }

    // Secondary writes (transactions, achievements, missions, leaderboard) run in parallel without blocking primary XP/Coins save
    const secondaryWrites: Promise<unknown>[] = [];

    if (transaction) {
      const txRef = doc(collection(db, 'gamification', profile.uid, 'transactions'), transaction.id);
      const userCoinTxRef = doc(
        collection(db, 'users', profile.uid, 'coinTransactions'),
        transaction.id
      );
      secondaryWrites.push(
        setDoc(txRef, {
          ...transaction,
          uid: profile.uid,
        }).catch(() => {}),
        setDoc(userCoinTxRef, {
          ...transaction,
          uid: profile.uid,
        }).catch(() => {})
      );
    }

    if (newAchievements && newAchievements.length > 0) {
      newAchievements.forEach((ach) => {
        secondaryWrites.push(
          setDoc(
            doc(collection(db, 'gamification', profile.uid, 'achievements'), ach.achievementId),
            {
              ...ach,
              uid: profile.uid,
            },
            { merge: true }
          ).catch(() => {})
        );
      });
    }

    if (updatedMissions && updatedMissions.length > 0) {
      updatedMissions.forEach((m) => {
        secondaryWrites.push(
          setDoc(
            doc(collection(db, 'gamification', profile.uid, 'missions'), m.id),
            {
              ...m,
              uid: profile.uid,
            },
            { merge: true }
          ).catch(() => {})
        );
      });
    }

    const classPeriodKey = `class_${profile.classNumber}`;
    const classEntryRef = doc(db, 'leaderboards', classPeriodKey, 'entries', profile.uid);
    if (profile.leaderboardOptOut || profile.isDemoAccount) {
      secondaryWrites.push(deleteDoc(classEntryRef).catch(() => {}));
    } else if (auth?.currentUser?.uid === profile.uid) {
      const statList = Object.values(profile.subjectStats || {});
      const totalQ = statList.reduce((acc, s) => acc + s.questionsAnswered, 0);
      const totalC = statList.reduce((acc, s) => acc + s.correctAnswers, 0);
      const avgAcc = totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;

      const safeLeaderboardName =
        String(profile.displayName || 'Student')
          .replace(/@.*/, '')
          .trim()
          .slice(0, 40) || 'Student';
      const safeClassNumber = Math.max(1, Math.min(12, Math.floor(Number(profile.classNumber) || 9)));

      secondaryWrites.push(
        setDoc(
          classEntryRef,
          {
            uid: profile.uid,
            displayName: safeLeaderboardName,
            classNumber: safeClassNumber,
            board: profile.board,
            totalXP: firestoreProfilePayload.totalXpEarned,
            currentLevel: firestoreProfilePayload.currentLevel,
            currentRank: firestoreProfilePayload.currentRank,
            quizzesCompleted: firestoreProfilePayload.totalQuizzesCompleted,
            averageAccuracy: avgAcc,
            equippedFrame: profile.equippedCosmetics?.profile_frame || '',
            updatedAt: firestoreProfilePayload.updatedAt,
          },
          { merge: true }
        ).catch(() => {})
      );
    }

    if (secondaryWrites.length > 0) {
      await Promise.allSettled(secondaryWrites);
    }
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `gamification/${profile.uid}`);
    } catch {
      // Never crash the learning UI if Firestore mirror fails transiently
    }
    return false;
  }
}

async function mirrorInventoryItemToFirestore(uid: string, itemId: string, costCoins: number): Promise<void> {
  if (!db || !canSyncWithFirestore(uid)) return;
  try {
    await setDoc(
      doc(collection(db, 'gamification', uid, 'inventory'), itemId),
      {
        uid,
        itemId,
        costCoins,
        unlockedAt: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking
  }
}

function pickHigherSnapshot(
  remote?: Partial<GamificationProfileState>,
  local?: Partial<GamificationProfileState>
): Partial<GamificationProfileState> | undefined {
  if (!remote && !local) return undefined;
  if (!remote) return local;
  if (!local) return remote;
  const mergedAi: Record<string, string[]> = { ...(local.completedAiTasks || {}) };
  if (remote.completedAiTasks && typeof remote.completedAiTasks === 'object') {
    for (const [k, list] of Object.entries(remote.completedAiTasks)) {
      if (Array.isArray(list)) {
        mergedAi[k] = Array.from(new Set([...(mergedAi[k] || []), ...list]));
      }
    }
  }

  // Reconcile XP using monotonic earned & spent counters so XP redemptions NEVER revert!
  const rXpSpent = Math.max(0, Math.floor(Number(remote.totalXpSpent || 0)));
  const lXpSpent = Math.max(0, Math.floor(Number(local.totalXpSpent || 0)));
  const rXpAvail = Math.max(0, Math.floor(Number(remote.totalXP || 0)));
  const lXpAvail = Math.max(0, Math.floor(Number(local.totalXP || 0)));
  const rXpEarned = Math.max(Math.floor(Number(remote.totalXpEarned || 0)), rXpAvail + rXpSpent);
  const lXpEarned = Math.max(Math.floor(Number(local.totalXpEarned || 0)), lXpAvail + lXpSpent);
  const totalXpEarned = Math.max(rXpEarned, lXpEarned);
  const totalXpSpent = Math.max(rXpSpent, lXpSpent);
  const totalXP = Math.max(0, totalXpEarned - totalXpSpent);

  // Reconcile coins using monotonic earned & redeemed counters so coin redemptions NEVER revert!
  const rRedeemed = Math.max(0, Math.floor(Number(remote.totalCoinsRedeemed || 0)));
  const lRedeemed = Math.max(0, Math.floor(Number(local.totalCoinsRedeemed || 0)));
  const rAvail = Math.max(0, Math.floor(Number(remote.availableCoins || 0)));
  const lAvail = Math.max(0, Math.floor(Number(local.availableCoins || 0)));
  const rEarned = Math.max(Math.floor(Number(remote.totalCoinsEarned || 0)), rAvail + rRedeemed);
  const lEarned = Math.max(Math.floor(Number(local.totalCoinsEarned || 0)), lAvail + lRedeemed);
  const totalCoinsEarned = Math.max(rEarned, lEarned);
  const totalCoinsRedeemed = Math.max(rRedeemed, lRedeemed);
  const availableCoins = Math.max(0, totalCoinsEarned - totalCoinsRedeemed);

  // Merge inventory & redemptions safely
  const invMap = new Map<string, StudentInventoryItem>();
  [...(local.inventory || []), ...(remote.inventory || [])].forEach((item) => {
    if (!item?.id) return;
    const prev = invMap.get(item.id);
    if (!prev) {
      invMap.set(item.id, item);
    } else {
      const newer = (item.acquiredAt || 0) >= (prev.acquiredAt || 0) ? item : prev;
      invMap.set(item.id, {
        ...prev,
        ...newer,
        usesRemaining:
          typeof item.usesRemaining === 'number' && typeof prev.usesRemaining === 'number'
            ? Math.min(item.usesRemaining, prev.usesRemaining)
            : newer.usesRemaining,
      });
    }
  });

  const redMap = new Map<string, RewardRedemptionRecord>();
  [...(local.redemptions || []), ...(remote.redemptions || [])].forEach((rec) => {
    if (rec?.id) redMap.set(rec.id, rec);
  });

  const achMap = new Map<string, UnlockedAchievementRecord>();
  [...(local.achievements || []), ...(remote.achievements || [])].forEach((a) => {
    if (a?.achievementId) achMap.set(a.achievementId, a);
  });

  const remoteIsNewer = Number(remote.updatedAt || 0) >= Number(local.updatedAt || 0);
  const equippedRewards = remoteIsNewer
    ? { ...(local.equippedRewards || {}), ...(remote.equippedRewards || {}) }
    : { ...(remote.equippedRewards || {}), ...(local.equippedRewards || {}) };

  const currentLevel = Math.max(
    Number(remote.currentLevel || 1),
    Number(local.currentLevel || 1)
  );
  const currentRank =
    Number(remote.currentLevel || 1) >= Number(local.currentLevel || 1)
      ? remote.currentRank || local.currentRank
      : local.currentRank || remote.currentRank;

  return {
    ...local,
    ...remote,
    totalXP,
    totalXpEarned,
    totalXpSpent,
    availableCoins,
    totalCoinsEarned,
    totalCoinsRedeemed,
    currentLevel,
    currentRank,
    currentStreak: Math.max(Number(remote.currentStreak || 0), Number(local.currentStreak || 0)),
    longestStreak: Math.max(Number(remote.longestStreak || 0), Number(local.longestStreak || 0)),
    totalQuizzesCompleted: Math.max(
      Number(remote.totalQuizzesCompleted || 0),
      Number(local.totalQuizzesCompleted || 0)
    ),
    achievements: Array.from(achMap.values()),
    equippedCosmetics: { ...(local.equippedCosmetics || {}), ...(remote.equippedCosmetics || {}) },
    ownedCosmetics: Array.from(
      new Set([...(local.ownedCosmetics || []), ...(remote.ownedCosmetics || [])])
    ),
    activeDoubleXpUntil: Math.max(
      Number(remote.activeDoubleXpUntil || 0),
      Number(local.activeDoubleXpUntil || 0)
    ),
    inventory: Array.from(invMap.values()),
    redemptions: Array.from(redMap.values())
      .sort((a, b) => b.redeemedAt - a.redeemedAt)
      .slice(0, 150),
    equippedRewards,
    completedAiTasks: mergedAi,
    updatedAt: Math.max(Number(remote.updatedAt || 0), Number(local.updatedAt || 0)),
  };
}

export async function syncGamificationProfile(params: {
  uid: string;
  displayName?: string;
  grade?: string;
  board?: string;
  localSnapshot?: Partial<GamificationProfileState>;
}): Promise<SyncProfileResponse> {
  const remoteSnapshot = await readFirestoreGamificationSnapshot(params.uid);
  const existingSnapshot = pickHigherSnapshot(remoteSnapshot, params.localSnapshot);
  const response = await apiJsonRequest<SyncProfileResponse>('/api/gamification/profile/sync', {
    method: 'POST',
    targetUid: params.uid,
    body: {
      uid: params.uid,
      displayName: params.displayName,
      grade: params.grade,
      board: params.board,
      dateKey: getLocalDateKey(),
      weekKey: getLocalWeekKey(),
      existingSnapshot,
    },
  });

  if (response.profile) {
    const reconciled = pickHigherSnapshot(response.profile, existingSnapshot) as GamificationProfileState;
    response.profile = {
      ...response.profile,
      ...reconciled,
    };
    await saveGamificationStateToFirestore(response.profile);
  }
  return response;
}

export async function submitLearningEvent(
  input: ClientLearningEventInput
): Promise<ClientLearningEventResponse> {
  // Always merge the freshest Firestore snapshot so cross-device XP/Coins are never overwritten
  const remoteSnapshot = await readFirestoreGamificationSnapshot(input.uid);
  const existingSnapshot = pickHigherSnapshot(remoteSnapshot, input.existingSnapshot);

  const response = await apiJsonRequest<ClientLearningEventResponse>('/api/gamification/event', {
    method: 'POST',
    targetUid: input.uid,
    body: {
      ...input,
      dateKey: getLocalDateKey(),
      weekKey: getLocalWeekKey(),
      existingSnapshot,
    },
  });

  if (response.profile && !response.antiFarmBlocked) {
    await saveGamificationStateToFirestore(
      response.profile,
      response.duplicate ? undefined : response.transaction,
      response.unlockedAchievements,
      response.completedMissions
    );
  }
  return response;
}

export async function purchaseCosmeticItem(
  uid: string,
  itemId: string
): Promise<{ success: boolean; profile: GamificationProfileState; item: CosmeticItem }> {
  const response = await apiJsonRequest<{
    success: boolean;
    profile: GamificationProfileState;
    item: CosmeticItem;
  }>('/api/gamification/cosmetics/purchase', {
    method: 'POST',
    targetUid: uid,
    body: { uid, itemId },
  });

  if (response.profile) {
    await saveGamificationStateToFirestore(response.profile);
    if (response.item) {
      await mirrorInventoryItemToFirestore(uid, response.item.id, response.item.costCoins);
    }
  }
  return response;
}

export async function equipCosmeticItem(
  uid: string,
  category: CosmeticCategory,
  itemId: string | null
): Promise<{ success: boolean; profile: GamificationProfileState }> {
  const response = await apiJsonRequest<{
    success: boolean;
    profile: GamificationProfileState;
  }>('/api/gamification/cosmetics/equip', {
    method: 'POST',
    targetUid: uid,
    body: { uid, category, itemId },
  });

  if (response.profile) {
    await saveGamificationStateToFirestore(response.profile);
  }
  return response;
}

/**
 * Mirrors an atomic Rewards Store redemption into all requested Firestore subcollections:
 * - users/{uid}/wallet/main
 * - users/{uid}/coinTransactions/{txId}
 * - users/{uid}/inventory/{itemId}
 * - users/{uid}/redemptions/{redemptionId}
 * - gamification/{uid} & gamification/{uid}/transactions/{txId}
 */
async function mirrorStoreRedemptionToFirestore(
  uid: string,
  profile: GamificationProfileState,
  redemption?: RewardRedemptionRecord,
  inventoryItem?: StudentInventoryItem,
  transaction?: GamificationTransaction
): Promise<void> {
  await saveGamificationStateToFirestore(profile, transaction);
  if (!db || !canSyncWithFirestore(uid)) return;
  try {
    const batch = writeBatch(db);
    if (inventoryItem) {
      batch.set(
        doc(db, 'users', uid, 'inventory', inventoryItem.id),
        { ...inventoryItem, uid },
        { merge: true }
      );
      batch.set(
        doc(db, 'gamification', uid, 'inventory', inventoryItem.id),
        {
          uid,
          itemId: inventoryItem.rewardId,
          name: inventoryItem.name,
          status: inventoryItem.status,
          unlockedAt: inventoryItem.acquiredAt,
        },
        { merge: true }
      );
    }
    if (redemption) {
      batch.set(
        doc(db, 'users', uid, 'redemptions', redemption.id),
        { ...redemption, uid },
        { merge: true }
      );
      batch.set(
        doc(db, 'gamification', uid, 'redemptions', redemption.id),
        { ...redemption, uid },
        { merge: true }
      );
    }
    await batch.commit();
  } catch {
    // Primary profile & wallet already synced by saveGamificationStateToFirestore
  }
}

export async function readFirestoreRewardRedemptions(
  uid: string,
  maxItems = 60
): Promise<RewardRedemptionRecord[]> {
  if (!db || !canSyncWithFirestore(uid)) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'redemptions'),
      orderBy('redeemedAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RewardRedemptionRecord)
      .filter((r) => Boolean(r && r.id));
  } catch {
    return [];
  }
}

export async function redeemStoreRewardItem(
  uid: string,
  rewardId: string,
  idempotencyKey: string,
  localProfile?: Partial<GamificationProfileState>,
  paymentMethod: RewardPaymentMethod = 'coins'
): Promise<ClientRewardRedemptionResponse> {
  const method: RewardPaymentMethod = paymentMethod === 'xp' ? 'xp' : 'coins';
  const remoteSnapshot = await readFirestoreGamificationSnapshot(uid);
  const existingSnapshot = pickHigherSnapshot(remoteSnapshot, localProfile);

  try {
    const response = await apiJsonRequest<ClientRewardRedemptionResponse>(
      '/api/gamification/rewards/redeem',
      {
        method: 'POST',
        targetUid: uid,
        body: {
          uid,
          rewardId,
          idempotencyKey,
          existingSnapshot,
          paymentMethod: method,
        },
      }
    );

    if (response.profile) {
      await mirrorStoreRedemptionToFirestore(
        uid,
        response.profile,
        response.redemption,
        response.inventoryItem,
        response.transaction
      );
    }
    return response;
  } catch (err: any) {
    // Only fall back to Firestore atomic transaction if network/server is transiently restarting
    const msg = String(err?.message || '');
    const isNetworkOrRestart =
      msg.toLowerCase().includes('restarting') ||
      msg.toLowerCase().includes('fetch') ||
      msg.toLowerCase().includes('temporarily unavailable');

    if (!isNetworkOrRestart || !db || !canSyncWithFirestore(uid)) {
      throw err;
    }

    const reward = getStoreRewardById(rewardId);
    if (!reward) throw new Error('Selected reward does not exist.');
    const now = Date.now();
    if (!isRewardCurrentlyAvailable(reward, now)) {
      throw new Error(`${reward.name} is no longer available.`);
    }

    const costXp = getRewardXpCost(reward);
    const costCoins = reward.costCoins;

    const gamifRef = doc(db, 'gamification', uid);
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(gamifRef);
      const base = (snap.exists()
        ? snap.data()
        : existingSnapshot || {}) as GamificationProfileState;

      const curInventory: StudentInventoryItem[] = Array.isArray(base.inventory) ? [...base.inventory] : [];
      const curRedemptions: RewardRedemptionRecord[] = Array.isArray(base.redemptions) ? [...base.redemptions] : [];

      if (curRedemptions.some((r) => r.idempotencyKey === idempotencyKey)) {
        return {
          success: true,
          duplicate: true,
          message: `${reward.name} was already redeemed.`,
          profile: base,
        } as ClientRewardRedemptionResponse;
      }

      if (reward.kind === 'permanent' && curInventory.some((it) => it.rewardId === reward.id)) {
        throw new Error(`You already own ${reward.name}. Visit My Inventory to equip it!`);
      }

      const currentCoins = Math.max(0, Math.floor(Number(base.availableCoins || 0)));
      const currentRedeemedCoins = Math.max(0, Math.floor(Number(base.totalCoinsRedeemed || 0)));
      let nextAvailable = currentCoins;
      let nextRedeemed = currentRedeemedCoins;
      let nextEarned = Math.max(
        currentCoins + currentRedeemedCoins,
        Math.floor(Number(base.totalCoinsEarned || 0))
      );

      const currentXp = Math.max(0, Math.floor(Number(base.totalXP || 0)));
      const currentXpSpent = Math.max(0, Math.floor(Number(base.totalXpSpent || 0)));
      let nextXp = currentXp;
      let nextXpSpent = currentXpSpent;
      const nextXpEarned = Math.max(
        currentXp + currentXpSpent,
        Math.floor(Number(base.totalXpEarned || 0))
      );

      if (method === 'xp') {
        if (currentXp < costXp) {
          const shortage = costXp - currentXp;
          throw new Error(
            `You need ${shortage} more XP to redeem ${reward.name}. Complete quizzes and study missions to earn more XP!`
          );
        }
        nextXp = currentXp - costXp;
        nextXpSpent = currentXpSpent + costXp;
      } else {
        if (currentCoins < costCoins) {
          const shortage = costCoins - currentCoins;
          throw new Error(
            `You need ${shortage} more SJ Coins to redeem ${reward.name}. Complete quizzes and study missions to earn more!`
          );
        }
        nextAvailable = currentCoins - costCoins;
        nextRedeemed = currentRedeemedCoins + costCoins;
      }

      const nextDoubleXpUntil = Number(base.activeDoubleXpUntil || 0);
      let mysteryOutcome: ClientRewardRedemptionResponse['mysteryOutcome'] | undefined;
      let activationStatus: RewardRedemptionRecord['activationStatus'] = 'ready';
      let invItem: StudentInventoryItem;

      if (reward.slot === 'mystery_box') {
        const bonusCoins = 250;
        nextAvailable += bonusCoins;
        nextEarned += bonusCoins;
        mysteryOutcome = {
          title: 'Golden Coin Vault!',
          detail: `Your Mystery Box revealed +${bonusCoins} bonus SJ Coins!`,
          bonusCoins,
        };
        invItem = {
          id: `inv_${reward.id}_${now}`,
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
        curInventory.unshift(invItem);
        activationStatus = 'used';
      } else if (reward.kind === 'consumable') {
        const existingIdx = curInventory.findIndex((it) => it.rewardId === reward.id);
        if (existingIdx >= 0) {
          const existing = { ...curInventory[existingIdx] };
          existing.usesRemaining = (existing.usesRemaining || 0) + (reward.usesPerRedemption || 1);
          existing.totalUses = (existing.totalUses || 0) + (reward.usesPerRedemption || 1);
          existing.status = 'owned';
          curInventory[existingIdx] = existing;
          invItem = existing;
        } else {
          invItem = {
            id: `inv_${reward.id}`,
            rewardId: reward.id,
            name: reward.name,
            category: reward.category,
            slot: reward.slot,
            kind: 'consumable',
            acquiredAt: now,
            status: 'owned',
            usesRemaining: reward.usesPerRedemption || 1,
            totalUses: reward.usesPerRedemption || 1,
          };
          curInventory.unshift(invItem);
        }
      } else {
        invItem = {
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
        curInventory.unshift(invItem);
      }

      const redemption: RewardRedemptionRecord = {
        id: `red_${now}_${Math.random().toString(36).slice(2, 7)}`,
        idempotencyKey,
        uid,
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
        inventoryItemId: invItem.id,
        outcomeSummary: mysteryOutcome ? `${mysteryOutcome.title}: ${mysteryOutcome.detail}` : undefined,
      };
      curRedemptions.unshift(redemption);

      const coinTx: GamificationTransaction = {
        id: `rew_${now}_${Math.random().toString(36).slice(2, 7)}`,
        idempotencyKey,
        uid,
        activityType: 'reward_redemption',
        title: method === 'xp' ? `Redeemed with XP: ${reward.name}` : `Redeemed: ${reward.name}`,
        xpDelta: method === 'xp' ? -costXp : 0,
        coinsDelta: method === 'coins' ? -costCoins : 0,
        createdAt: now,
        verified: true,
        metadata: {
          rewardId: reward.id,
          paymentMethod: method,
        },
      };

      const nextProfile: GamificationProfileState = {
        ...base,
        uid,
        totalXP: nextXp,
        totalXpEarned: nextXpEarned,
        totalXpSpent: nextXpSpent,
        availableCoins: nextAvailable,
        totalCoinsEarned: nextEarned,
        totalCoinsRedeemed: nextRedeemed,
        activeDoubleXpUntil: nextDoubleXpUntil,
        inventory: curInventory.slice(0, 100),
        redemptions: curRedemptions.slice(0, 150),
        updatedAt: now,
      };

      tx.set(gamifRef, nextProfile, { merge: true });
      tx.set(
        doc(db, 'users', uid, 'wallet', 'main'),
        {
          uid,
          balance: nextAvailable,
          totalCoinsEarned: nextEarned,
          totalCoinsRedeemed: nextRedeemed,
          xpBalance: nextXp,
          totalXpEarned: nextXpEarned,
          totalXpSpent: nextXpSpent,
          updatedAt: now,
        },
        { merge: true }
      );
      tx.set(doc(db, 'users', uid, 'inventory', invItem.id), { ...invItem, uid }, { merge: true });
      tx.set(doc(db, 'users', uid, 'redemptions', redemption.id), { ...redemption, uid }, { merge: true });
      tx.set(doc(db, 'users', uid, 'coinTransactions', coinTx.id), { ...coinTx, uid }, { merge: true });

      return {
        success: true,
        message: `Successfully redeemed ${reward.name}!`,
        profile: nextProfile,
        redemption,
        inventoryItem: invItem,
        transaction: coinTx,
        mysteryOutcome,
      } as ClientRewardRedemptionResponse;
    });

    if (result.profile) {
      await saveGamificationStateToFirestore(result.profile, result.transaction);
    }
    return result;
  }
}

export async function equipStoreRewardItem(
  uid: string,
  slot: RewardSlot,
  rewardId: string | null,
  avatarVariant?: string,
  localProfile?: Partial<GamificationProfileState>
): Promise<{ success: boolean; profile: GamificationProfileState }> {
  const response = await apiJsonRequest<{
    success: boolean;
    profile: GamificationProfileState;
  }>('/api/gamification/rewards/equip', {
    method: 'POST',
    targetUid: uid,
    body: {
      uid,
      slot,
      rewardId,
      avatarVariant,
      existingSnapshot: localProfile,
    },
  });

  if (response.profile) {
    await saveGamificationStateToFirestore(response.profile);
  }
  return response;
}

export async function activateConsumableRewardItem(
  uid: string,
  inventoryItemId: string,
  localProfile?: Partial<GamificationProfileState>
): Promise<{ success: boolean; message: string; profile: GamificationProfileState; expiresAt?: number }> {
  const response = await apiJsonRequest<{
    success: boolean;
    message: string;
    profile: GamificationProfileState;
    expiresAt?: number;
  }>('/api/gamification/rewards/activate', {
    method: 'POST',
    targetUid: uid,
    body: {
      uid,
      inventoryItemId,
      existingSnapshot: localProfile,
    },
  });

  if (response.profile) {
    await saveGamificationStateToFirestore(response.profile);
    if (db && canSyncWithFirestore(uid)) {
      const updatedItem = response.profile.inventory?.find(
        (it) => it.id === inventoryItemId || it.rewardId === inventoryItemId
      );
      if (updatedItem) {
        setDoc(
          doc(db, 'users', uid, 'inventory', updatedItem.id),
          { ...updatedItem, uid },
          { merge: true }
        ).catch(() => {});
      }
    }
  }
  return response;
}

export async function updateLeaderboardPrivacy(
  uid: string,
  leaderboardOptOut: boolean
): Promise<{ success: boolean; profile: GamificationProfileState }> {
  const response = await apiJsonRequest<{
    success: boolean;
    profile: GamificationProfileState;
  }>('/api/gamification/preferences', {
    method: 'POST',
    targetUid: uid,
    body: { uid, leaderboardOptOut },
  });

  if (response.profile) {
    await saveGamificationStateToFirestore(response.profile);
  }
  return response;
}

export async function fetchGamificationLeaderboard(params: {
  uid?: string;
  type: 'class' | 'subject' | 'weekly' | 'monthly' | 'friends';
  classNumber?: StudentClassNumber;
  board?: string;
  subject?: string;
  friendUids?: string[];
}): Promise<GamificationLeaderboardEntry[]> {
  const response = await apiJsonRequest<{
    success: boolean;
    entries: GamificationLeaderboardEntry[];
  }>('/api/gamification/leaderboard', {
    method: 'POST',
    body: params,
  });
  return response.entries || [];
}

export async function fetchAdaptiveRecommendations(params: {
  grade?: string;
  classNumber?: StudentClassNumber;
  board?: string;
  weakTopics?: string[];
  subjects?: string[];
}): Promise<AdaptiveRecommendationItem[]> {
  const response = await apiJsonRequest<{
    success: boolean;
    recommendations: AdaptiveRecommendationItem[];
  }>('/api/gamification/adaptive-recommendations', {
    method: 'POST',
    body: params,
  });
  return response.recommendations || [];
}

export async function fetchAiDailyTasks(params: {
  grade?: string;
  classNumber?: StudentClassNumber;
  board?: string;
  subjects?: string[];
  dateKey?: string;
}): Promise<{ tasks: AIDailyTaskItem[]; source: 'ai' | 'curriculum' }> {
  const response = await apiJsonRequest<{
    success: boolean;
    tasks: AIDailyTaskItem[];
    source?: 'ai' | 'curriculum';
  }>('/api/gamification/ai-daily-tasks', {
    method: 'POST',
    body: {
      ...params,
      dateKey: params.dateKey || getLocalDateKey(),
    },
  });
  return {
    tasks: Array.isArray(response.tasks) ? response.tasks : [],
    source: response.source === 'ai' ? 'ai' : 'curriculum',
  };
}

export async function fetchAdminGamificationOverview(): Promise<AdminGamificationOverview> {
  return apiJsonRequest<AdminGamificationOverview & { success: boolean }>(
    '/api/gamification/admin/overview',
    { method: 'GET' }
  );
}

export async function updateAdminRewardConfig(
  patch: Partial<RewardRuleConfig>
): Promise<{ success: boolean; config: RewardRuleConfig }> {
  const response = await apiJsonRequest<{ success: boolean; config: RewardRuleConfig }>(
    '/api/gamification/admin/config',
    {
      method: 'PUT',
      body: patch,
    }
  );
  // Mirror admin reward configuration to Firestore /rewards/default_config
  if (db && response.config) {
    setDoc(
      doc(db, 'rewards', 'default_config'),
      {
        ...response.config,
        updatedAt: Date.now(),
      },
      { merge: true }
    ).catch(() => {});
  }
  return response;
}

export async function createAdminAchievement(payload: {
  title: string;
  description: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  iconKey?: string;
  metricKey: AchievementDefinition['metricKey'];
  threshold: number;
  xpBonus: number;
  coinBonus: number;
}): Promise<{ success: boolean; achievement: AchievementDefinition }> {
  return apiJsonRequest<{ success: boolean; achievement: AchievementDefinition }>(
    '/api/gamification/admin/achievements',
    {
      method: 'POST',
      body: payload,
    }
  );
}
