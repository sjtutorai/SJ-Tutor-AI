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
  ClientLearningEventResponse,
  equipCosmeticItem,
  fetchGamificationLeaderboard,
  purchaseCosmeticItem,
  submitLearningEvent,
  syncGamificationProfile,
  updateLeaderboardPrivacy,
} from '../services/gamificationService';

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
  isLoading: boolean;
  isQuizOrExamActive: boolean;
  setQuizOrExamActive: (active: boolean) => void;
  syncStudentIdentity: (identity: StudentIdentitySyncInput) => Promise<void>;
  refreshProfile: () => Promise<void>;
  recordLearningEvent: (
    opts: RecordLearningEventOptions
  ) => Promise<ClientLearningEventResponse | null>;
  purchaseCosmetic: (itemId: string) => Promise<{ success: boolean; message: string }>;
  equipCosmetic: (category: CosmeticCategory, itemId: string | null) => Promise<void>;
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
  isLoading: false,
  isQuizOrExamActive: false,
  setQuizOrExamActive: () => {},
  syncStudentIdentity: async () => {},
  refreshProfile: async () => {},
  recordLearningEvent: async () => null,
  purchaseCosmetic: async () => ({ success: false, message: 'Not initialized' }),
  equipCosmetic: async () => {},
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
  const queuedToastsRef = useRef<CelebrationToastItem[]>([]);
  const queuedLevelUpRef = useRef<LevelUpBannerState | null>(null);
  const quizActiveRef = useRef(false);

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

  const syncStudentIdentity = useCallback(async (identity: StudentIdentitySyncInput) => {
    if (!identity?.uid) return;
    identityRef.current = identity;
    setIsLoading(true);
    try {
      const res = await syncGamificationProfile(identity);
      setProfile(res.profile);
      setTransactions(res.transactions || []);
      if (res.config) setConfig(res.config);
      if (res.achievementsCatalog) setAchievementsCatalog(res.achievementsCatalog);
      if (res.cosmeticsCatalog) setCosmeticsCatalog(res.cosmeticsCatalog);
    } catch (err) {
      console.warn('[GamificationContext] Profile sync failed, using local fallback missions:', err);
      setProfile((prev) => {
        if (prev && prev.missions && prev.missions.length > 0) return prev;
        const classNum = parseStudentClassNumber(identity.grade || '10');
        const board = identity.board || 'CBSE';
        const dateKey = getLocalDateKey();
        const weekKey = getLocalWeekKey();
        const level = calculateLevelProgress(prev?.totalXP || 0);
        return {
          uid: identity.uid,
          displayName: identity.displayName || 'Scholar',
          classNumber: classNum,
          board,
          totalXP: prev?.totalXP || 0,
          availableCoins: prev?.availableCoins || 0,
          currentLevel: level.level,
          currentRank: level.rank,
          currentStreak: prev?.currentStreak || 0,
          longestStreak: prev?.longestStreak || 0,
          lastStudyDate: prev?.lastStudyDate || dateKey,
          totalGamesPlayed: prev?.totalGamesPlayed || 0,
          totalQuizzesCompleted: prev?.totalQuizzesCompleted || 0,
          totalChaptersCompleted: prev?.totalChaptersCompleted || 0,
          totalTutorSessions: prev?.totalTutorSessions || 0,
          totalRevisionsCompleted: prev?.totalRevisionsCompleted || 0,
          totalMathQuestionsSolved: prev?.totalMathQuestionsSolved || 0,
          totalScienceQuizzesCompleted: prev?.totalScienceQuizzesCompleted || 0,
          totalPracticeQuestionsSolved: prev?.totalPracticeQuestionsSolved || 0,
          totalStudyGoalsCompleted: prev?.totalStudyGoalsCompleted || 0,
          leaderboardOptOut: Boolean(prev?.leaderboardOptOut),
          equippedCosmetics: prev?.equippedCosmetics || {},
          ownedCosmetics: prev?.ownedCosmetics || [],
          achievements: prev?.achievements || [],
          missions: buildMissionsForStudent(classNum, dateKey, weekKey, DEFAULT_REWARD_CONFIG),
          subjectStats: prev?.subjectStats || {},
          examMockHistory: prev?.examMockHistory || [],
          updatedAt: Date.now(),
        };
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!identityRef.current?.uid) return;
    await syncStudentIdentity(identityRef.current);
  }, [syncStudentIdentity]);

  // Automatically hydrate on Firebase auth session changes
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const existing = identityRef.current;
        void syncStudentIdentity({
          uid: firebaseUser.uid,
          displayName: existing?.displayName || firebaseUser.displayName || undefined,
          grade: existing?.grade,
          board: existing?.board,
        });
      } else if (!identityRef.current?.uid?.startsWith('sjt_')) {
        identityRef.current = null;
        setProfile(null);
        setTransactions([]);
      }
    });
    return () => unsubscribe();
  }, [syncStudentIdentity]);

  const recordLearningEvent = useCallback(
    async (opts: RecordLearningEventOptions): Promise<ClientLearningEventResponse | null> => {
      const uid = identityRef.current?.uid || auth?.currentUser?.uid;
      if (!uid) return null;

      try {
        const res = await submitLearningEvent({
          uid,
          displayName: identityRef.current?.displayName || auth?.currentUser?.displayName || undefined,
          grade: identityRef.current?.grade,
          board: identityRef.current?.board,
          ...opts,
        });

        if (res.profile) {
          setProfile(res.profile);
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
              title: res.transaction?.title || 'Learning Activity Verified',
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
        console.warn('[GamificationContext] Event submission notice:', err);
        return null;
      }
    },
    [enqueueToast]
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
    () => calculateLevelProgress(profile?.totalXP || 0),
    [profile?.totalXP]
  );

  const adaptiveProfile = useMemo(
    () =>
      getClassAdaptiveProfile(
        String(profile?.classNumber || identityRef.current?.grade || '10'),
        profile?.board || identityRef.current?.board || 'CBSE'
      ),
    [profile?.classNumber, profile?.board]
  );

  const value = useMemo<GamificationContextValue>(
    () => ({
      profile,
      levelInfo,
      adaptiveProfile,
      transactions,
      config,
      achievementsCatalog,
      cosmeticsCatalog,
      isLoading,
      isQuizOrExamActive,
      setQuizOrExamActive,
      syncStudentIdentity,
      refreshProfile,
      recordLearningEvent,
      purchaseCosmetic,
      equipCosmetic,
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
      isLoading,
      isQuizOrExamActive,
      syncStudentIdentity,
      refreshProfile,
      recordLearningEvent,
      purchaseCosmetic,
      equipCosmetic,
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
