import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Coins,
  Compass,
  Flame,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { formatRemainingTimeShort, getStoreRewardById } from '../shared/rewardsCatalog';
import { ShoppingBagCoinIcon } from './ShoppingBagCoinIcon';
import { AppMode, UserProfile } from '../types';
import { useGamification } from './GamificationContext';
import {
  AdaptiveRecommendationItem,
  AIDailyTaskItem,
  fetchAdaptiveRecommendations,
  fetchAiDailyTasks,
} from '../services/gamificationService';
import {
  buildMissionsForStudent,
  COSMETIC_CATALOG,
  getClassAdaptiveProfile,
  getLocalDateKey,
  getLocalWeekKey,
} from '../shared/gamificationConfig';
import { SettingsService } from '../services/settingsService';
import { safeLocalStorageSet } from '../utils/storageGuard';

interface DashboardGamificationHubProps {
  userProfile: UserProfile;
  onNavigateMode: (mode: AppMode) => void;
  onQuickSubjectStudy: (
    subject: string,
    mode: AppMode,
    chapter?: string,
    difficulty?: 'Easy' | 'Medium' | 'Hard',
    taskId?: string
  ) => void;
}

export const DashboardGamificationHub: React.FC<DashboardGamificationHubProps> = ({
  userProfile,
  onNavigateMode,
  onQuickSubjectStudy,
}) => {
  const {
    profile,
    levelInfo,
    adaptiveProfile: contextAdaptiveProfile,
    config,
    isLoading,
    isDoubleXpActive,
    doubleXpExpiresAt,
  } = useGamification();
  const [missionTab, setMissionTab] = useState<'daily' | 'weekly'>('daily');
  const [aiRecs, setAiRecs] = useState<AdaptiveRecommendationItem[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [settingsTick, setSettingsTick] = useState(0);

  useEffect(() => {
    const onSettingsChanged = () => setSettingsTick((t) => t + 1);
    window.addEventListener('settings-changed', onSettingsChanged);
    return () => window.removeEventListener('settings-changed', onSettingsChanged);
  }, []);

  const effectiveGrade = useMemo(() => {
    void settingsTick;
    const settingsGrade = (SettingsService.getSettings().learning.grade || '').trim();
    const profileSettingsGrade = (userProfile.userSettings?.learning?.grade || '').trim();
    const profileGrade = (userProfile.grade || '').trim();
    const valid = (val: string) => (val && val.toLowerCase() !== 'none' ? val : '');
    return (
      valid(settingsGrade) ||
      valid(profileSettingsGrade) ||
      valid(profileGrade) ||
      String(profile?.classNumber || contextAdaptiveProfile.classNumber || '10')
    );
  }, [settingsTick, userProfile.userSettings?.learning?.grade, userProfile.grade, profile?.classNumber, contextAdaptiveProfile.classNumber]);

  const effectiveBoard = useMemo(
    () => (userProfile.board || profile?.board || 'CBSE').trim() || 'CBSE',
    [userProfile.board, profile?.board]
  );

  const adaptiveProfile = useMemo(
    () => getClassAdaptiveProfile(effectiveGrade, effectiveBoard),
    [effectiveGrade, effectiveBoard]
  );

  const todayKey = getLocalDateKey();
  const weekKey = getLocalWeekKey();
  const taskOwnerKey = profile?.uid || userProfile.uid || 'guest';
  const aiTasksStorageKey = `sjtutor_ai_daily_tasks_v2_${taskOwnerKey}_${adaptiveProfile.classNumber}_${todayKey}`;
  const syncedCompletedIds = useMemo(
    () => new Set<string>(profile?.completedAiTasks?.[todayKey] || []),
    [profile?.completedAiTasks, todayKey]
  );

  const [aiDailyTasks, setAiDailyTasks] = useState<AIDailyTaskItem[]>(() => {
    try {
      const saved = localStorage.getItem(aiTasksStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage read error
    }
    return [];
  });
  const [loadingAiTasks, setLoadingAiTasks] = useState(false);

  // Sync cross-device completed AI Daily Tasks from Firestore into local state and auto-remove claimed items
  useEffect(() => {
    if (syncedCompletedIds.size === 0) return;
    setAiDailyTasks((prev) => {
      const filtered = prev.filter((t) => !t.completed && !syncedCompletedIds.has(t.id));
      if (filtered.length !== prev.length) {
        safeLocalStorageSet(aiTasksStorageKey, JSON.stringify(filtered));
        return filtered;
      }
      return prev;
    });
  }, [syncedCompletedIds, aiTasksStorageKey]);

  const syncedCompletedIdsRef = React.useRef<Set<string>>(syncedCompletedIds);
  syncedCompletedIdsRef.current = syncedCompletedIds;
  const subjectStatsKeysRef = React.useRef<string>('');
  subjectStatsKeysRef.current = Object.keys(profile?.subjectStats || {}).join(',');

  // Hydrate or generate today's AI Daily Tasks once per class/day/user so claiming never triggers a reload loop
  useEffect(() => {
    let cancelled = false;
    try {
      const saved = localStorage.getItem(aiTasksStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const remaining = parsed.filter(
            (t: AIDailyTaskItem) => !t.completed && !syncedCompletedIdsRef.current.has(t.id)
          );
          setAiDailyTasks(remaining);
          // Only fetch fresh tasks if nothing was ever saved today (empty array after claiming means all done!)
          if (parsed.length > 0 || syncedCompletedIdsRef.current.size > 0) {
            return;
          }
        }
      }
    } catch {
      // ignore
    }

    const loadInitialTasks = async () => {
      setLoadingAiTasks(true);
      try {
        const subjects = subjectStatsKeysRef.current
          ? subjectStatsKeysRef.current.split(',').filter(Boolean)
          : [];
        const { tasks } = await fetchAiDailyTasks({
          grade: effectiveGrade,
          classNumber: adaptiveProfile.classNumber,
          board: effectiveBoard,
          subjects: subjects.length > 0 ? subjects : adaptiveProfile.recommendedSubjects.slice(0, 3),
          dateKey: todayKey,
        });
        if (!cancelled && tasks.length > 0) {
          const remaining = tasks.filter(
            (t) => !t.completed && !syncedCompletedIdsRef.current.has(t.id)
          );
          setAiDailyTasks(remaining);
          safeLocalStorageSet(aiTasksStorageKey, JSON.stringify(remaining));
        }
      } catch {
        // Fallback curriculum-aligned AI tasks if network is offline
        if (!cancelled) {
          const recSubjects = adaptiveProfile.recommendedSubjects;
          const fallback: AIDailyTaskItem[] = [
            {
              id: `ai_local_${todayKey}_1`,
              title: `${recSubjects[0] || 'Mathematics'} Practice Quiz`,
              description: `Complete a Class ${adaptiveProfile.classNumber} quiz in ${recSubjects[0] || 'Mathematics'} to earn XP & Coins.`,
              subject: recSubjects[0] || 'Mathematics',
              chapter: adaptiveProfile.adaptiveChallenges[0]?.chapter || 'Core Concepts',
              mode: 'QUIZ',
              difficulty: adaptiveProfile.classNumber >= 10 ? 'Medium' : 'Easy',
              xpReward: config.quizCompleteXp || 15,
              coinReward: config.quizCompleteCoins || 5,
              completed: false,
            },
            {
              id: `ai_local_${todayKey}_2`,
              title: `${recSubjects[1] || 'Science'} Concept Summary`,
              description: `Review a quick Class ${adaptiveProfile.classNumber} chapter summary in ${recSubjects[1] || 'Science'}.`,
              subject: recSubjects[1] || 'Science',
              chapter: adaptiveProfile.adaptiveChallenges[1]?.chapter || 'Key Principles',
              mode: 'SUMMARY',
              difficulty: 'Medium',
              xpReward: config.quizCompleteXp || 15,
              coinReward: config.quizCompleteCoins || 5,
              completed: false,
            },
            {
              id: `ai_local_${todayKey}_3`,
              title: `${recSubjects[2] || recSubjects[0] || 'English'} AI Tutor Session`,
              description: `Ask SJ Tutor AI to walk through key ${recSubjects[2] || recSubjects[0] || 'English'} concepts.`,
              subject: recSubjects[2] || recSubjects[0] || 'English',
              chapter: adaptiveProfile.adaptiveChallenges[2]?.chapter || 'Revision Practice',
              mode: 'TUTOR',
              difficulty: 'Easy',
              xpReward: config.quizCompleteXp || 15,
              coinReward: config.quizCompleteCoins || 5,
              completed: false,
            },
          ];
          const remainingFallback = fallback.filter((t) => !syncedCompletedIdsRef.current.has(t.id));
          setAiDailyTasks(remainingFallback);
          safeLocalStorageSet(aiTasksStorageKey, JSON.stringify(remainingFallback));
        }
      } finally {
        if (!cancelled) setLoadingAiTasks(false);
      }
    };

    void loadInitialTasks();
    return () => {
      cancelled = true;
    };
  }, [aiTasksStorageKey, adaptiveProfile, config.quizCompleteCoins, config.quizCompleteXp, effectiveBoard, effectiveGrade, todayKey]);

  const handleRefreshAiDailyTasks = async () => {
    setLoadingAiTasks(true);
    try {
      const subjects = Object.keys(profile?.subjectStats || {});
      const { tasks } = await fetchAiDailyTasks({
        grade: effectiveGrade,
        classNumber: adaptiveProfile.classNumber,
        board: effectiveBoard,
        subjects: subjects.length > 0 ? subjects : adaptiveProfile.recommendedSubjects.slice(0, 3),
        dateKey: `${todayKey}_${Date.now().toString(36).slice(-4)}`,
      });
      if (tasks.length > 0) {
        const fresh = tasks.filter((t) => !syncedCompletedIdsRef.current.has(t.id));
        setAiDailyTasks(fresh);
        safeLocalStorageSet(aiTasksStorageKey, JSON.stringify(fresh));
      }
    } catch {
      // keep existing tasks
    } finally {
      setLoadingAiTasks(false);
    }
  };

  const resolveTaskChallengeAction = (task: AIDailyTaskItem): {
    label: string;
    appMode: AppMode;
    buttonClass: string;
    badgeLabel: string;
    isQuiz: boolean;
  } => {
    const rawMode = String(task.mode || '').toUpperCase();
    const combinedText = `${task.title || ''} ${task.description || ''}`.toLowerCase();

    if (rawMode === 'SUMMARY' || (!rawMode && /\bsummary|summarize|revision notes\b/.test(combinedText))) {
      return {
        label: 'Read Summary',
        appMode: AppMode.SUMMARY,
        buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
        badgeLabel: 'Summary Challenge',
        isQuiz: false,
      };
    }
    if (rawMode === 'TUTOR' || (!rawMode && /\btutor|doubt|explain|ask ai\b/.test(combinedText))) {
      return {
        label: 'Ask AI Tutor',
        appMode: AppMode.TUTOR,
        buttonClass: 'bg-violet-600 hover:bg-violet-700 text-white',
        badgeLabel: 'AI Tutor Challenge',
        isQuiz: false,
      };
    }
    if (rawMode === 'HOMEWORK' || (!rawMode && /\bhomework|worksheet|numerical|solve problem\b/.test(combinedText))) {
      return {
        label: 'Solve Homework',
        appMode: AppMode.HOMEWORK,
        buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        badgeLabel: 'Homework Challenge',
        isQuiz: false,
      };
    }
    if (rawMode === 'NOTES' || (!rawMode && /\bnotes|schedule|flashcard\b/.test(combinedText))) {
      return {
        label: 'Open Notes',
        appMode: AppMode.NOTES,
        buttonClass: 'bg-sky-600 hover:bg-sky-700 text-white',
        badgeLabel: 'Notes Challenge',
        isQuiz: false,
      };
    }
    if (rawMode === 'TIMER' || (!rawMode && /\btimer|pomodoro|focus session\b/.test(combinedText))) {
      return {
        label: 'Start Timer',
        appMode: AppMode.TIMER,
        buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
        badgeLabel: 'Focus Challenge',
        isQuiz: false,
      };
    }

    return {
      label: 'Start Quiz',
      appMode: AppMode.QUIZ,
      buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
      badgeLabel: 'Quiz Challenge',
      isQuiz: true,
    };
  };

  const handleLaunchAiDailyTask = (task: AIDailyTaskItem) => {
    const action = resolveTaskChallengeAction(task);
    onQuickSubjectStudy(
      task.subject,
      action.appMode,
      task.chapter,
      task.difficulty,
      action.isQuiz ? task.id : undefined
    );
  };

  const fallbackMissions = useMemo(
    () => buildMissionsForStudent(adaptiveProfile.classNumber, todayKey, weekKey, config),
    [adaptiveProfile.classNumber, todayKey, weekKey, config]
  );

  const missions = useMemo(() => {
    const profileMissions = profile?.missions || [];
    const hasMatchingClass =
      profileMissions.length > 0 && profileMissions[0]?.classNumber === adaptiveProfile.classNumber;
    const source = hasMatchingClass ? profileMissions : fallbackMissions;
    return source.filter((m) => m.period === missionTab);
  }, [profile?.missions, fallbackMissions, adaptiveProfile.classNumber, missionTab]);

  const unclaimedAiDailyTasks = useMemo(
    () => aiDailyTasks.filter((t) => !t.completed && !syncedCompletedIds.has(t.id)),
    [aiDailyTasks, syncedCompletedIds]
  );

  const completedAiTasksCount = syncedCompletedIds.size;
  const completedMissionCount = missions.filter((m) => m.completed).length;
  const totalDisplayedTasks =
    missionTab === 'daily'
      ? unclaimedAiDailyTasks.length + completedAiTasksCount + missions.length
      : missions.length;
  const totalCompletedTasks =
    missionTab === 'daily' ? completedAiTasksCount + completedMissionCount : completedMissionCount;

  const equippedDashboardAccent = useMemo(() => {
    const id = profile?.equippedCosmetics?.dashboard_appearance;
    return COSMETIC_CATALOG.find((c) => c.id === id);
  }, [profile?.equippedCosmetics?.dashboard_appearance]);

  const weakTopics = useMemo(() => {
    if (!profile?.subjectStats) return [];
    const list: string[] = [];
    Object.values(profile.subjectStats).forEach((s) => {
      if (Array.isArray(s.weakTopics)) list.push(...s.weakTopics);
    });
    return Array.from(new Set(list)).slice(0, 5);
  }, [profile?.subjectStats]);

  const examMockStats = useMemo(() => {
    const mocks = profile?.examMockHistory || [];
    if (mocks.length === 0) return null;
    const avg = Math.round(mocks.reduce((sum, m) => sum + m.percentage, 0) / mocks.length);
    return {
      count: mocks.length,
      averagePercent: avg,
      latest: mocks[0],
    };
  }, [profile?.examMockHistory]);

  const handleLoadRecommendations = async () => {
    setLoadingRecs(true);
    setRecsError(null);
    try {
      const subjects = Object.keys(profile?.subjectStats || {});
      const list = await fetchAdaptiveRecommendations({
        grade: userProfile.grade || String(adaptiveProfile.classNumber),
        classNumber: adaptiveProfile.classNumber,
        board: userProfile.board || profile?.board || 'CBSE',
        weakTopics,
        subjects: subjects.length > 0 ? subjects : adaptiveProfile.recommendedSubjects,
      });
      setAiRecs(list);
    } catch (err: any) {
      setRecsError(err?.message || 'Unable to generate recommendations right now.');
    } finally {
      setLoadingRecs(false);
    }
  };

  const resolveMissionActionMeta = (mission: { targetType: string; title?: string; description?: string }) => {
    const text = `${mission.title || ''} ${mission.description || ''}`.toLowerCase();
    switch (mission.targetType) {
      case 'math_questions':
        return {
          label: 'Practice Maths',
          run: () => onQuickSubjectStudy('Mathematics', AppMode.QUIZ),
        };
      case 'science_quiz':
        return {
          label: 'Science Quiz',
          run: () => onQuickSubjectStudy('Science', AppMode.QUIZ),
        };
      case 'high_accuracy_quiz':
        return {
          label: 'Accuracy Challenge',
          run: () => onNavigateMode(AppMode.QUIZ),
        };
      case 'practice_questions':
        return {
          label: 'Solve Questions',
          run: () => onNavigateMode(AppMode.QUIZ),
        };
      case 'tutor_session':
      case 'ai_tutor':
        return {
          label: 'Ask AI Tutor',
          run: () => onNavigateMode(AppMode.TUTOR),
        };
      case 'summary_read':
      case 'chapter_summary':
      case 'revision':
        return {
          label: 'Read Summary',
          run: () => onNavigateMode(AppMode.SUMMARY),
        };
      case 'homework_solve':
      case 'homework':
        return {
          label: 'Solve Homework',
          run: () => onNavigateMode(AppMode.HOMEWORK),
        };
      case 'study_timer':
      case 'focus_minutes':
        return {
          label: 'Start Timer',
          run: () => onNavigateMode(AppMode.TIMER),
        };
      case 'notes_review':
      case 'notes':
        return {
          label: 'Open Notes',
          run: () => onNavigateMode(AppMode.NOTES),
        };
      default: {
        if (/\bsummary|summarize\b/.test(text)) {
          return { label: 'Read Summary', run: () => onNavigateMode(AppMode.SUMMARY) };
        }
        if (/\btutor|doubt\b/.test(text)) {
          return { label: 'Ask AI Tutor', run: () => onNavigateMode(AppMode.TUTOR) };
        }
        if (/\bhomework\b/.test(text)) {
          return { label: 'Solve Homework', run: () => onNavigateMode(AppMode.HOMEWORK) };
        }
        if (/\bnotes|schedule\b/.test(text)) {
          return { label: 'Open Notes', run: () => onNavigateMode(AppMode.NOTES) };
        }
        if (/\btimer|focus\b/.test(text)) {
          return { label: 'Start Timer', run: () => onNavigateMode(AppMode.TIMER) };
        }
        return {
          label: 'Take Quiz',
          run: () => onNavigateMode(AppMode.QUIZ),
        };
      }
    }
  };

  const equippedRewards = profile?.equippedRewards || {};
  const hasAuroraDashboardBg =
    equippedRewards.dashboard_background === 'reward_dashboard_background';
  const hasAnimatedEffects =
    equippedRewards.dashboard_effects === 'reward_animated_dashboard_effects';
  const hasExclusiveWidget =
    equippedRewards.dashboard_widgets === 'reward_exclusive_dashboard_widgets';
  const hasSpecialGreeting =
    equippedRewards.greeting_style === 'reward_special_greeting_messages';
  const equippedTitleMeta = equippedRewards.title
    ? getStoreRewardById(equippedRewards.title)
    : undefined;

  const overallAccuracy = useMemo(() => {
    const stats = Object.values(profile?.subjectStats || {});
    const q = stats.reduce((sum, s) => sum + (s.questionsAnswered || 0), 0);
    const c = stats.reduce((sum, s) => sum + (s.correctAnswers || 0), 0);
    return q > 0 ? Math.round((c / q) * 100) : 0;
  }, [profile?.subjectStats]);

  const accentBarGradient = hasAuroraDashboardBg
    ? 'from-sky-500 via-indigo-500 to-amber-400'
    : equippedDashboardAccent?.previewClass || 'from-indigo-600 via-blue-600 to-violet-600';

  return (
    <section aria-label="Student Learning Progression and Missions" className="space-y-5">
      {/* Row A: Level, Rank, Coins & Class-Adaptive Mode Banner */}
      <div
        className={`relative rounded-2xl border shadow-[0_6px_28px_-8px_rgba(15,23,42,0.08)] overflow-hidden ${
          hasAuroraDashboardBg
            ? 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border-indigo-700/60 text-white'
            : 'bg-white dark:bg-slate-900 border-slate-200/85 dark:border-slate-800'
        }`}
      >
        {hasAnimatedEffects && (
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl animate-pulse"
            aria-hidden="true"
          />
        )}
        <div className={`h-1.5 w-full bg-gradient-to-r ${accentBarGradient}`} />
        <div className="relative z-10 p-4 sm:p-6">
          {hasSpecialGreeting && (
            <div
              className={`mb-3.5 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 ${
                hasAuroraDashboardBg
                  ? 'bg-white/10 text-sky-200 border border-white/10'
                  : 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border border-sky-200/70 dark:border-sky-800/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span>
                Welcome back, <strong>{userProfile.displayName || profile?.displayName || 'Scholar'}</strong>
                {equippedTitleMeta?.titleBadgeText ? ` (${equippedTitleMeta.titleBadgeText})` : ''} — every completed quiz brings you closer to your next milestone!
              </span>
            </div>
          )}

          {isDoubleXpActive && doubleXpExpiresAt > Date.now() && (
            <div className="mb-3.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 fill-current" />
                Double XP Booster Active — All completed quizzes award 2× XP!
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {formatRemainingTimeShort(doubleXpExpiresAt)}
              </span>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Identity & Level Progress */}
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex flex-col items-center justify-center shadow-md shrink-0">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-85 leading-none">
                  LVL
                </span>
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums leading-tight">
                  {levelInfo.level}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {levelInfo.rankTier?.name || levelInfo.rank}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 whitespace-nowrap">
                    <Compass className="w-3 h-3 shrink-0" />
                    {adaptiveProfile.modeName}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap">
                    Class {adaptiveProfile.classNumber} • {profile?.board || userProfile.board || 'CBSE'}
                  </span>
                </div>

                {/* XP Bar */}
                <div className="mt-2.5 max-w-xl">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                      {(profile?.totalXP || 0).toLocaleString()} Total XP
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {levelInfo.level < 100
                        ? `${levelInfo.xpIntoLevel}/${Math.max(1, levelInfo.nextLevelXp - levelInfo.currentLevelFloorXp)} XP to Lv.${levelInfo.level + 1}`
                        : 'Max Level 100 Reached'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
                      className={`h-full rounded-full transition-[width] duration-500 ease-out bg-gradient-to-r ${accentBarGradient}`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Right Stats & Action */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
                <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="leading-tight">
                  <div className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                    {(profile?.availableCoins || 0).toLocaleString()}
                  </div>
                  <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 uppercase">
                    Coins
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
                <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="leading-tight">
                  <div className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                    {profile?.achievements?.length || 0}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase">
                    Badges
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateMode(AppMode.REWARDS)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBagCoinIcon className="w-3.5 h-3.5" />
                <span>Rewards Store</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateMode(AppMode.PROFILE)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Badges &amp; Ranks</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Exclusive Dashboard Widget (Unlocked & Equipped from SJ Rewards Store) */}
          {hasExclusiveWidget && (
            <div
              className={`mt-4 pt-3.5 border-t grid grid-cols-2 sm:grid-cols-4 gap-3 ${
                hasAuroraDashboardBg
                  ? 'border-white/10'
                  : 'border-slate-100 dark:border-slate-800'
              }`}
            >
              <div
                className={`rounded-xl px-3 py-2.5 ${
                  hasAuroraDashboardBg ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${hasAuroraDashboardBg ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                  Quizzes Solved
                </p>
                <p className={`text-base font-extrabold font-mono tabular-nums mt-0.5 ${hasAuroraDashboardBg ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                  {(profile?.totalQuizzesCompleted || 0).toLocaleString()}
                </p>
              </div>
              <div
                className={`rounded-xl px-3 py-2.5 ${
                  hasAuroraDashboardBg ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${hasAuroraDashboardBg ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                  Avg Accuracy
                </p>
                <p className={`text-base font-extrabold font-mono tabular-nums mt-0.5 ${hasAuroraDashboardBg ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {overallAccuracy}%
                </p>
              </div>
              <div
                className={`rounded-xl px-3 py-2.5 ${
                  hasAuroraDashboardBg ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${hasAuroraDashboardBg ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                  Questions Solved
                </p>
                <p className={`text-base font-extrabold font-mono tabular-nums mt-0.5 ${hasAuroraDashboardBg ? 'text-sky-300' : 'text-indigo-600 dark:text-indigo-400'}`}>
                  {(profile?.totalPracticeQuestionsSolved || 0).toLocaleString()}
                </p>
              </div>
              <div
                className={`rounded-xl px-3 py-2.5 ${
                  hasAuroraDashboardBg ? 'bg-white/10' : 'bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${hasAuroraDashboardBg ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                  Lifetime Coins
                </p>
                <p className={`text-base font-extrabold font-mono tabular-nums mt-0.5 ${hasAuroraDashboardBg ? 'text-amber-300' : 'text-amber-600 dark:text-amber-400'}`}>
                  {Math.max(profile?.totalCoinsEarned || 0, profile?.availableCoins || 0).toLocaleString()}
                </p>
              </div>
            </div>
          )}

          {/* Class 10 / 12 Strict Separation Notice between Academic Marks and Gamification */}
          {adaptiveProfile.examMarksSeparated && (
            <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>
                  <strong className="text-slate-900 dark:text-white">
                    Board Exam Readiness Mode:
                  </strong>{' '}
                  Academic mock exam scores are tracked independently from XP and Coins.
                </span>
              </div>
              {examMockStats ? (
                <span className="font-mono tabular-nums font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 rounded-lg border border-blue-200/70 dark:border-blue-800/60 whitespace-nowrap">
                  Mock Avg: {examMockStats.averagePercent}% ({examMockStats.count}{' '}
                  {examMockStats.count === 1 ? 'exam' : 'exams'})
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onQuickSubjectStudy(
                      adaptiveProfile.recommendedSubjects[0] || 'Mathematics',
                      AppMode.QUIZ
                    )
                  }
                  className="text-blue-600 dark:text-blue-400 font-bold hover:underline whitespace-nowrap text-left sm:text-right cursor-pointer"
                >
                  Take a timed board mock test →
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row B: Daily & Weekly Missions + Class-Adaptive Interactive Challenges & AI Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily & Weekly Missions */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 shadow-[0_6px_28px_-8px_rgba(15,23,42,0.06)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  <Target className="w-3.5 h-3.5" />
                  <span>Study Missions</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {missionTab === 'daily' ? 'Today’s Learning Missions' : 'Weekly Study Challenges'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {missionTab === 'daily' && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshAiDailyTasks()}
                    disabled={loadingAiTasks}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                    title="Generate fresh AI Daily Tasks for your class"
                  >
                    <Sparkles className={`w-3 h-3 ${loadingAiTasks ? 'animate-spin' : ''}`} />
                    <span>{loadingAiTasks ? 'Generating...' : 'AI Tasks'}</span>
                  </button>
                )}
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setMissionTab('daily')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      missionTab === 'daily'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setMissionTab('weekly')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      missionTab === 'weekly'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Weekly
                  </button>
                </div>
              </div>
            </div>

            {isLoading && missions.length === 0 && aiDailyTasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading your Class {adaptiveProfile.classNumber} missions...
              </div>
            ) : (
              <div className="space-y-3">
                {/* AI-Generated Daily Learning Tasks (each task routes to its matching study challenge) */}
                {missionTab === 'daily' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 px-0.5">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        AI Daily Learning Tasks (Class {adaptiveProfile.classNumber})
                      </span>
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                        {unclaimedAiDailyTasks.length > 0
                          ? `${unclaimedAiDailyTasks.length} ${unclaimedAiDailyTasks.length === 1 ? 'Challenge' : 'Challenges'}`
                          : 'All Completed Today'}
                      </span>
                    </div>
                    {unclaimedAiDailyTasks.length > 0 ? (
                      unclaimedAiDailyTasks.map((task) => {
                        const displayXp = config.quizCompleteXp || task.xpReward || 15;
                        const displayCoins = config.quizCompleteCoins || task.coinReward || 5;
                        const taskAction = resolveTaskChallengeAction(task);
                        return (
                          <div
                            key={task.id}
                            className="p-3.5 rounded-xl border transition-colors bg-indigo-50/45 dark:bg-indigo-950/20 border-indigo-200/75 dark:border-indigo-900/50"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {task.title}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {task.description}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums font-bold">
                                  <span className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-sans text-[10px]">
                                    {task.subject}
                                  </span>
                                  {taskAction.isQuiz ? (
                                    <>
                                      <span className="text-indigo-600 dark:text-indigo-400">
                                        +{displayXp} XP
                                      </span>
                                      <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                                        <Coins className="w-3 h-3" />+{displayCoins} Coins
                                      </span>
                                      <span className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
                                        on quiz completion
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-[10px] font-sans font-semibold text-indigo-600 dark:text-indigo-400">
                                      {taskAction.badgeLabel}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLaunchAiDailyTask(task)}
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${taskAction.buttonClass}`}
                                >
                                  <span>{taskAction.label}</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : !loadingAiTasks ? (
                      <div className="p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                            {completedAiTasksCount > 0
                              ? `All ${completedAiTasksCount} AI Daily ${completedAiTasksCount === 1 ? 'Task' : 'Tasks'} completed!`
                              : 'Ready for a fresh set of Class ' + adaptiveProfile.classNumber + ' AI learning tasks.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRefreshAiDailyTasks()}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>New AI Tasks</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Auto-tracked Study Missions */}
                {missions.map((mission) => {
                  const pct = Math.min(
                    100,
                    Math.round((mission.currentCount / Math.max(1, mission.targetCount)) * 100)
                  );
                  const missionAction = resolveMissionActionMeta(mission);
                  return (
                    <div
                      key={mission.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        mission.completed
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/60'
                          : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/75 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {mission.completed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <Flame className="w-4 h-4 text-indigo-500 shrink-0" />
                            )}
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {mission.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {mission.description}
                          </p>
                        </div>

                        {!mission.completed ? (
                          <button
                            type="button"
                            onClick={missionAction.run}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {missionAction.label}
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                            Completed
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                        <div className="flex-1 min-w-[90px] h-2 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full transition-all duration-500 ${
                              mission.completed
                                ? 'bg-emerald-500'
                                : 'bg-gradient-to-r from-indigo-600 to-blue-500'
                            }`}
                          />
                        </div>
                        <span className="text-[11px] font-mono tabular-nums font-bold text-slate-600 dark:text-slate-300 shrink-0">
                          {mission.currentCount}/{mission.targetCount}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                          +{mission.xpReward} XP
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 shrink-0">
                          <Coins className="w-3 h-3" />+{mission.coinReward} Pts
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums font-semibold">
              {totalCompletedTasks}/{totalDisplayedTasks} {missionTab} missions completed
            </span>
            <span>Complete any quiz to earn XP &amp; Coins automatically</span>
          </div>
        </div>

        {/* Class-Adaptive Interactive Challenges & AI Coach */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 shadow-[0_6px_28px_-8px_rgba(15,23,42,0.06)] p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{adaptiveProfile.modeName}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  Class {adaptiveProfile.classNumber} Interactive Study Paths
                </h3>
              </div>

              <button
                type="button"
                onClick={handleLoadRecommendations}
                disabled={loadingRecs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRecs ? 'animate-spin' : ''}`} />
                <span>{loadingRecs ? 'Analyzing...' : 'AI Study Coach'}</span>
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 mb-3.5 leading-relaxed">
              {adaptiveProfile.tagline}
            </p>

            {/* Class-Adaptive Quick Challenges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(adaptiveProfile.adaptiveChallenges || []).slice(0, 4).map((ch) => {
                const actionLabel =
                  ch.mode === 'SUMMARY'
                    ? 'Read Summary'
                    : ch.mode === 'TUTOR'
                    ? 'Ask AI Tutor'
                    : ch.mode === 'HOMEWORK'
                    ? 'Solve Homework'
                    : 'Start Quiz';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      onQuickSubjectStudy(
                        ch.subject,
                        ch.mode === 'SUMMARY'
                          ? AppMode.SUMMARY
                          : ch.mode === 'TUTOR'
                          ? AppMode.TUTOR
                          : ch.mode === 'HOMEWORK'
                          ? AppMode.HOMEWORK
                          : AppMode.QUIZ,
                        ch.chapter,
                        ch.difficulty
                      )
                    }
                    className="text-left p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-white dark:hover:bg-slate-800 transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ch.title}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {ch.description}
                      </p>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] font-bold">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className="text-indigo-600 dark:text-indigo-400 truncate">{ch.subject}</span>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span className="text-slate-500 dark:text-slate-400">{ch.difficulty}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 whitespace-nowrap shrink-0">
                        {actionLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Optional AI Adaptive Recommendations Output */}
            {recsError && (
              <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{recsError}</p>
            )}
            {aiRecs.length > 0 && (
              <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Personalized Next Steps</span>
                </div>
                {aiRecs.map((rec, idx) => (
                  <button
                    key={`${rec.chapter}-${idx}`}
                    type="button"
                    onClick={() =>
                      onQuickSubjectStudy(
                        rec.subject,
                        rec.mode === 'SUMMARY'
                          ? AppMode.SUMMARY
                          : rec.mode === 'TUTOR'
                          ? AppMode.TUTOR
                          : AppMode.QUIZ,
                        rec.chapter,
                        rec.difficulty
                      )
                    }
                    className="w-full text-left p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60 hover:border-indigo-400 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {rec.title} — {rec.subject}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {rec.chapter} • {rec.reason}
                      </p>
                    </div>
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
              Curriculum-locked to Class {adaptiveProfile.classNumber}
            </span>
            <button
              type="button"
              onClick={() => onNavigateMode(AppMode.QUIZ)}
              className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
            >
              Custom Quiz →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
