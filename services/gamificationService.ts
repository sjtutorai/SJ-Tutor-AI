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
  setDoc,
  Unsubscribe,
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
  mode: 'QUIZ' | 'SUMMARY' | 'TUTOR' | 'NOTES';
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
    typeof userData.availableCoins === 'number' ||
    (userData.completedAiTasks && typeof userData.completedAiTasks === 'object');
  if (!hasAny) return undefined;
  return {
    totalXP: typeof userData.totalXP === 'number' ? Math.max(0, Math.floor(userData.totalXP)) : undefined,
    availableCoins:
      typeof userData.availableCoins === 'number'
        ? Math.max(0, Math.floor(userData.availableCoins))
        : undefined,
    currentLevel:
      typeof userData.currentLevel === 'number'
        ? Math.max(1, Math.floor(userData.currentLevel))
        : undefined,
    currentRank: typeof userData.currentRank === 'string' ? userData.currentRank : undefined,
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
    const firestoreProfilePayload = {
      uid: profile.uid,
      displayName: profile.displayName,
      classNumber: profile.classNumber,
      board: profile.board,
      totalXP: Math.max(0, Math.floor(profile.totalXP || 0)),
      availableCoins: Math.max(0, Math.floor(profile.availableCoins || 0)),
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
      achievements: profile.achievements || [],
      missions: profile.missions || [],
      completedAiTasks: profile.completedAiTasks || {},
      subjectStats: profile.subjectStats || {},
      examMockHistory: (profile.examMockHistory || []).slice(0, 30),
      updatedAt: Math.floor(profile.updatedAt || Date.now()),
    };

    const primaryWrites = await Promise.allSettled([
      setDoc(profileRef, firestoreProfilePayload, { merge: true }),
      // Mirror summary XP/Coins/completedAiTasks on users/{uid} in parallel so cross-device views always receive updates
      setDoc(
        doc(db, 'users', profile.uid),
        {
          totalXP: firestoreProfilePayload.totalXP,
          availableCoins: firestoreProfilePayload.availableCoins,
          currentLevel: firestoreProfilePayload.currentLevel,
          currentRank: firestoreProfilePayload.currentRank,
          completedAiTasks: firestoreProfilePayload.completedAiTasks,
          gamificationUpdatedAt: firestoreProfilePayload.updatedAt,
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
      secondaryWrites.push(
        setDoc(txRef, {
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

      secondaryWrites.push(
        setDoc(
          classEntryRef,
          {
            uid: profile.uid,
            displayName: profile.displayName,
            classNumber: profile.classNumber,
            board: profile.board,
            totalXP: firestoreProfilePayload.totalXP,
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
  return {
    ...local,
    ...remote,
    totalXP: Math.max(Number(remote.totalXP || 0), Number(local.totalXP || 0)),
    availableCoins: Math.max(Number(remote.availableCoins || 0), Number(local.availableCoins || 0)),
    completedAiTasks: mergedAi,
  };
}

export async function syncGamificationProfile(params: {
  uid: string;
  displayName?: string;
  grade?: string;
  board?: string;
}): Promise<SyncProfileResponse> {
  const existingSnapshot = await readFirestoreGamificationSnapshot(params.uid);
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
