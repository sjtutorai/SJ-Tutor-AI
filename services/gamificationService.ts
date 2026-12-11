import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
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

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const user = auth?.currentUser;
    if (user) {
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
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown } = {}
): Promise<T> {
  const headers = await getAuthHeaders();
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

function isFirebaseOwner(uid: string): boolean {
  return Boolean(db && auth?.currentUser?.uid && auth.currentUser.uid === uid);
}

/**
 * Loads existing Firestore gamification snapshot so progress survives server restarts
 * and stays synchronized across mobile, tablet, and desktop devices.
 */
async function readFirestoreSnapshot(uid: string): Promise<Partial<GamificationProfileState> | undefined> {
  if (!db || !isFirebaseOwner(uid)) return undefined;
  try {
    const snap = await getDoc(doc(db, 'gamification', uid));
    if (snap.exists()) {
      return snap.data() as Partial<GamificationProfileState>;
    }
  } catch (err) {
    // Non-fatal: server state still hydrates cleanly
    console.warn('[GamificationService] Snapshot read notice:', err);
  }
  return undefined;
}

/**
 * Mirrors server-validated gamification state into Firestore collections:
 * - gamification/{uid}
 * - gamification/{uid}/transactions/{txId}
 * - gamification/{uid}/achievements/{achievementId}
 * - gamification/{uid}/missions/{missionId}
 * - gamification/{uid}/inventory/{itemId}
 * - leaderboards/class_{classNumber}/entries/{uid} & leaderboards/weekly_{weekKey}/entries/{uid}
 */
async function mirrorVerifiedStateToFirestore(
  profile: GamificationProfileState,
  transaction?: GamificationTransaction,
  newAchievements?: UnlockedAchievementRecord[],
  updatedMissions?: MissionProgressItem[]
): Promise<void> {
  if (!db || !isFirebaseOwner(profile.uid)) return;

  try {
    const profileRef = doc(db, 'gamification', profile.uid);
    const firestoreProfilePayload = {
      uid: profile.uid,
      displayName: profile.displayName,
      classNumber: profile.classNumber,
      board: profile.board,
      totalXP: profile.totalXP,
      availableCoins: profile.availableCoins,
      currentLevel: profile.currentLevel,
      currentRank: profile.currentRank,
      currentStreak: profile.currentStreak,
      longestStreak: profile.longestStreak,
      lastStudyDate: profile.lastStudyDate,
      totalGamesPlayed: profile.totalGamesPlayed,
      totalQuizzesCompleted: profile.totalQuizzesCompleted,
      totalChaptersCompleted: profile.totalChaptersCompleted,
      totalTutorSessions: profile.totalTutorSessions,
      totalRevisionsCompleted: profile.totalRevisionsCompleted,
      totalMathQuestionsSolved: profile.totalMathQuestionsSolved,
      totalScienceQuizzesCompleted: profile.totalScienceQuizzesCompleted,
      totalPracticeQuestionsSolved: profile.totalPracticeQuestionsSolved,
      totalStudyGoalsCompleted: profile.totalStudyGoalsCompleted,
      leaderboardOptOut: Boolean(profile.leaderboardOptOut || profile.isDemoAccount),
      ...(profile.isDemoAccount ? { isDemoAccount: true } : {}),
      equippedCosmetics: profile.equippedCosmetics || {},
      ownedCosmetics: profile.ownedCosmetics || [],
      achievements: profile.achievements || [],
      missions: profile.missions || [],
      subjectStats: profile.subjectStats || {},
      examMockHistory: (profile.examMockHistory || []).slice(0, 30),
      updatedAt: profile.updatedAt,
    };

    await setDoc(profileRef, firestoreProfilePayload, { merge: true });

    if (transaction) {
      const txRef = doc(collection(db, 'gamification', profile.uid, 'transactions'), transaction.id);
      await setDoc(txRef, {
        ...transaction,
        uid: profile.uid,
      });
    }

    if (newAchievements && newAchievements.length > 0) {
      await Promise.all(
        newAchievements.map((ach) =>
          setDoc(
            doc(collection(db, 'gamification', profile.uid, 'achievements'), ach.achievementId),
            {
              ...ach,
              uid: profile.uid,
            },
            { merge: true }
          )
        )
      );
    }

    if (updatedMissions && updatedMissions.length > 0) {
      await Promise.all(
        updatedMissions.map((m) =>
          setDoc(
            doc(collection(db, 'gamification', profile.uid, 'missions'), m.id),
            {
              ...m,
              uid: profile.uid,
            },
            { merge: true }
          )
        )
      );
    }

    // Privacy-safe leaderboard mirror (removes entry if opted out)
    const classPeriodKey = `class_${profile.classNumber}`;
    const classEntryRef = doc(db, 'leaderboards', classPeriodKey, 'entries', profile.uid);
    if (profile.leaderboardOptOut || profile.isDemoAccount) {
      await deleteDoc(classEntryRef).catch(() => {});
    } else {
      const statList = Object.values(profile.subjectStats || {});
      const totalQ = statList.reduce((acc, s) => acc + s.questionsAnswered, 0);
      const totalC = statList.reduce((acc, s) => acc + s.correctAnswers, 0);
      const avgAcc = totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0;

      await setDoc(
        classEntryRef,
        {
          uid: profile.uid,
          displayName: profile.displayName,
          classNumber: profile.classNumber,
          board: profile.board,
          totalXP: profile.totalXP,
          currentLevel: profile.currentLevel,
          currentRank: profile.currentRank,
          quizzesCompleted: profile.totalQuizzesCompleted,
          averageAccuracy: avgAcc,
          equippedFrame: profile.equippedCosmetics?.profile_frame || '',
          updatedAt: profile.updatedAt,
        },
        { merge: true }
      );
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `gamification/${profile.uid}`);
    } catch {
      // Never crash the learning UI if Firestore mirror fails transiently
    }
  }
}

async function mirrorInventoryItemToFirestore(uid: string, itemId: string, costCoins: number): Promise<void> {
  if (!db || !isFirebaseOwner(uid)) return;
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

export async function syncGamificationProfile(params: {
  uid: string;
  displayName?: string;
  grade?: string;
  board?: string;
}): Promise<SyncProfileResponse> {
  const existingSnapshot = await readFirestoreSnapshot(params.uid);
  const response = await apiJsonRequest<SyncProfileResponse>('/api/gamification/profile/sync', {
    method: 'POST',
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
    void mirrorVerifiedStateToFirestore(response.profile);
  }
  return response;
}

export async function submitLearningEvent(
  input: ClientLearningEventInput
): Promise<ClientLearningEventResponse> {
  const response = await apiJsonRequest<ClientLearningEventResponse>('/api/gamification/event', {
    method: 'POST',
    body: {
      ...input,
      dateKey: getLocalDateKey(),
      weekKey: getLocalWeekKey(),
    },
  });

  if (response.profile && !response.duplicate) {
    void mirrorVerifiedStateToFirestore(
      response.profile,
      response.transaction,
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
    body: { uid, itemId },
  });

  if (response.profile) {
    void mirrorVerifiedStateToFirestore(response.profile);
    if (response.item) {
      void mirrorInventoryItemToFirestore(uid, response.item.id, response.item.costCoins);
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
    body: { uid, category, itemId },
  });

  if (response.profile) {
    void mirrorVerifiedStateToFirestore(response.profile);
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
    body: { uid, leaderboardOptOut },
  });

  if (response.profile) {
    void mirrorVerifiedStateToFirestore(response.profile);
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
