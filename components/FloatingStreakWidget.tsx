import React, { useState, useEffect, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import { 
  Trophy, 
  Calendar as CalendarIcon, 
  Sparkles, 
  X, 
  Gift, 
  CheckCircle2, 
  Lock, 
  Share2, 
  Volume2, 
  VolumeX, 
  Zap, 
  ShieldCheck, 
  Users,
  Info,
  ChevronRight,
  Award,
  Crown,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  useStreak, 
  STREAK_MILESTONES, 
  LeaderboardEntry, 
  getLocalDateString,
  get24HourStreakProgress,
  StreakCycleProgress
} from './StreakContext';
import { 
  STREAK_TIERS, 
  StreakTier,
  getStreakTier, 
  getStreakTierProgress, 
  StreakTierIcon, 
  StreakBadgePill,
  AnimatedStreakLevelCrest
} from './StreakTierBadge';
import { UserProfile } from '../types';
import { useGamification } from './GamificationContext';

interface FloatingStreakWidgetProps {
  userProfile?: UserProfile;
  userId?: string | null;
  onProfileUpdate?: (updates: Partial<UserProfile>) => void;
}

export const FloatingStreakWidget: React.FC<FloatingStreakWidgetProps> = ({ 
  userProfile,
  userId,
  onProfileUpdate 
}) => {
  const { 
    streak, 
    isStudiedToday, 
    claimMilestone, 
    fetchLeaderboard 
  } = useStreak();
  const { isQuizOrExamActive } = useGamification();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'weekly' | 'tiers' | 'roadmap' | 'calendar' | 'leaderboard' | 'guide'>('weekly');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [claimStatusMsg, setClaimStatusMsg] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isNewlyAchievedPulse, setIsNewlyAchievedPulse] = useState(false);

  // Local celebratory toast when streak increases after completing 24-hour cycle and study activity
  const [celebrationModal, setCelebrationModal] = useState<{
    show: boolean;
    streakCount: number;
    milestone: number | null;
  } | null>(null);

  // Realtime 24-hour streak cycle visual progress and countdown
  const [cycleProgress, setCycleProgress] = useState<StreakCycleProgress>(() => get24HourStreakProgress(streak));

  useEffect(() => {
    const updateProgress = () => {
      setCycleProgress(get24HourStreakProgress(streak));
    };
    updateProgress();
    const interval = setInterval(updateProgress, 1000);
    return () => clearInterval(interval);
  }, [streak.lastStudyTimestamp, streak.lastStudyDate]);

  // STRICT POLICY: Only display streak increased celebration when the 24 hours is completed and user completes study activity to claim it
  useEffect(() => {
    const handleStreakClaimed = (e: Event) => {
      const customEvent = e as CustomEvent<{ streakCount: number; milestone: number | null; actionType?: string }>;
      const streakCount = customEvent.detail?.streakCount || streak.currentStreak || 1;
      const milestone = customEvent.detail?.milestone || STREAK_MILESTONES.find(m => m.days === streakCount)?.days || null;

      setIsNewlyAchievedPulse(true);
      setCelebrationModal({
        show: true,
        streakCount,
        milestone,
      });

      // Confetti burst for milestone / claimed daily streak
      try {
        confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.7 },
          colors: ['#f59e0b', '#ef4444', '#10b981', '#6366f1'],
        });
      } catch (err) {
        console.warn('Confetti burst error:', err);
      }

      playCelebrationChime();

      // Reset pulse after 10 seconds
      const t = setTimeout(() => setIsNewlyAchievedPulse(false), 10000);
      return () => clearTimeout(t);
    };

    window.addEventListener('sjtutor_streak_incremented', handleStreakClaimed);
    return () => {
      window.removeEventListener('sjtutor_streak_incremented', handleStreakClaimed);
    };
  }, [streak.currentStreak]);

  // Always start at bottom-right corner on mount/login; remains draggable during the session
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  const [isDraggingActive, setIsDraggingActive] = useState(false);
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, startPosX: 0, startPosY: 0 });
  const badgeRef = useRef<HTMLDivElement>(null);

  // Reset Floating Streak badge back to bottom-right corner whenever a user logs in
  useEffect(() => {
    setPosition(null);
    try {
      localStorage.removeItem('sjtutor_streak_widget_pos');
    } catch {
      // ignore
    }
  }, [userId]);

  useEffect(() => {
    const handleResetToCorner = () => {
      setPosition(null);
      try {
        localStorage.removeItem('sjtutor_streak_widget_pos');
      } catch {
        // ignore
      }
    };
    window.addEventListener('sjtutor_user_logged_in', handleResetToCorner);
    return () => window.removeEventListener('sjtutor_user_logged_in', handleResetToCorner);
  }, []);

  // Keep widget in bounds on window resize
  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => {
        if (!prev) return null;
        const clampedX = Math.max(8, Math.min(window.innerWidth - 92, prev.x));
        const clampedY = Math.max(8, Math.min(window.innerHeight - 108, prev.y));
        if (clampedX !== prev.x || clampedY !== prev.y) {
          return { x: clampedX, y: clampedY };
        }
        return prev;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Play pleasant web audio celebration chime
  const playCelebrationChime = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + idx * 0.09);
        gain.gain.setValueAtTime(0.18, audioCtx.currentTime + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + idx * 0.09 + 0.35);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + idx * 0.09);
        osc.stop(audioCtx.currentTime + idx * 0.09 + 0.4);
      });
    } catch {
      // Audio context not allowed or unsupported
    }
  };

  const currentStreak = streak.currentStreak || 0;
  const highestStreak = streak.highestStreak || currentStreak;
  const totalLearningDays = streak.streakHistory?.length || (currentStreak > 0 ? currentStreak : 0);

  // Active streak tier and progress (strictly automatic based on streak level)
  const userTier = useMemo(() => getStreakTier(currentStreak), [currentStreak]);
  const activeBoardTier: StreakTier = userTier;
  const tierProgress = useMemo(() => getStreakTierProgress(currentStreak), [currentStreak]);
  const nextMilestone = useMemo(
    () => STREAK_MILESTONES.find((m) => currentStreak < m.days) || null,
    [currentStreak]
  );

  // Load leaderboard when tab is opened
  useEffect(() => {
    if (isOpen && activeTab === 'leaderboard') {
      setLoadingLeaderboard(true);
      fetchLeaderboard()
        .then((data) => {
          setLeaderboard(data);
          setLoadingLeaderboard(false);
        })
        .catch(() => setLoadingLeaderboard(false));
    }
  }, [isOpen, activeTab, fetchLeaderboard]);

  // Handle milestone reward claim
  const handleClaim = async (days: number) => {
    const res = await claimMilestone(days);
    if (res.success) {
      playCelebrationChime();
      setClaimStatusMsg(res.message);
      if (onProfileUpdate && userProfile) {
        onProfileUpdate({
          credits: (userProfile.credits || 100) + res.creditsAdded,
        });
      }
      setTimeout(() => setClaimStatusMsg(null), 4000);
    } else {
      setClaimStatusMsg(res.message);
      setTimeout(() => setClaimStatusMsg(null), 3000);
    }
  };

  // Calculate Current Week (Monday to Sunday)
  const currentWeek = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 is Sunday, 1 is Mon, ... 6 is Sat
    const distToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + distToMonday);

    const days: {
      dayName: string;
      shortDate: string;
      dateStr: string;
      completed: boolean;
      isToday: boolean;
      isFuture: boolean;
    }[] = [];

    const historySet = new Set(streak.streakHistory || []);
    const todayStr = getLocalDateString(now);
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dStr = getLocalDateString(d);
      const isToday = dStr === todayStr;
      const isCompleted = historySet.has(dStr);
      const isFuture = d > now && !isToday;

      days.push({
        dayName: dayNames[i],
        shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        dateStr: dStr,
        completed: isCompleted,
        isToday,
        isFuture,
      });
    }

    return days;
  }, [streak.streakHistory]);

  // Generate 30-day activity map
  const last30Days = useMemo(() => {
    const days: { dateStr: string; dayNum: number; dayOfWeek: string; completed: boolean; isToday: boolean }[] = [];
    const today = new Date();
    const historySet = new Set(streak.streakHistory || []);
    const todayStr = getLocalDateString(today);

    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dStr = getLocalDateString(d);
      days.push({
        dateStr: dStr,
        dayNum: d.getDate(),
        dayOfWeek: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
        completed: historySet.has(dStr),
        isToday: dStr === todayStr,
      });
    }
    return days;
  }, [streak.streakHistory]);

  // Share streak achievement
  const handleShare = () => {
    const shareText = `🔥 I'm on a ${currentStreak} Day Streak on SJ Tutor AI! Best record: ${highestStreak} Days with ${totalLearningDays} total learning days. Keep learning! 🚀`;
    if (navigator.share) {
      navigator.share({
        title: 'SJ Tutor AI Daily Streak',
        text: shareText,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareText);
      setClaimStatusMsg('Streak stats copied to clipboard! 📋');
      setTimeout(() => setClaimStatusMsg(null), 3000);
    }
  };

  // Drag handlers for the floating button
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDragging.current = false;
    setIsDraggingActive(true);

    const rect = badgeRef.current?.getBoundingClientRect();
    const currentX = rect ? rect.left : (position ? position.x : window.innerWidth - 80);
    const currentY = rect ? rect.top : (position ? position.y : window.innerHeight - 80);

    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      startPosX: currentX,
      startPosY: currentY,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture fallback
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const deltaX = e.clientX - dragStart.current.x;
    const deltaY = e.clientY - dragStart.current.y;
    const dist = Math.hypot(deltaX, deltaY);

    if (dist > 4) {
      isDragging.current = true;
      const newX = Math.max(8, Math.min(window.innerWidth - 64, dragStart.current.startPosX + deltaX));
      const newY = Math.max(8, Math.min(window.innerHeight - 64, dragStart.current.startPosY + deltaY));
      setPosition({ x: newX, y: newY });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDraggingActive(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer release fallback
    }

    if (isDragging.current) {
      // Calculate latest position from drag
      const deltaX = e.clientX - dragStart.current.x;
      const deltaY = e.clientY - dragStart.current.y;
      const finalX = Math.max(8, Math.min(window.innerWidth - 92, dragStart.current.startPosX + deltaX));
      const finalY = Math.max(8, Math.min(window.innerHeight - 108, dragStart.current.startPosY + deltaY));
      const finalPos = { x: finalX, y: finalY };
      setPosition(finalPos);

      setTimeout(() => {
        isDragging.current = false;
      }, 80);
    } else {
      setIsOpen(true);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDraggingActive(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer cancel fallback
    }
    isDragging.current = false;
  };

  if (isQuizOrExamActive) {
    return null;
  }

  return (
    <>
      {/* Floating Streak Widget Button - Surrounded Circle with Dynamic Tier Icon (Draggable Anywhere) */}
      {!isOpen && (
      <div
        id="floating-streak-container"
        style={
          position
            ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto' }
            : {}
        }
        className={`fixed ${!position ? 'bottom-[74px] right-3 md:bottom-6 md:right-6' : ''} z-30 select-none touch-none max-w-[88px]`}
      >
        <div className="relative group flex flex-col items-center">
          {/* Floating Hover Card with 24-Hour Progress Bar (anchored right so it never clips off-screen) */}
          <div className="hidden sm:block absolute bottom-full right-0 mb-3 opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap z-50 transform scale-95 group-hover:scale-100">
            <div className="px-3 py-2 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-700/80 text-white min-w-[196px]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-400" /> 24h Cycle
                </span>
                <span className={`text-[11px] font-black font-mono ${cycleProgress.canClaim ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {cycleProgress.canClaim ? '✨ 100%' : `${cycleProgress.progressPercent}%`}
                </span>
              </div>
              
              {/* Mini visual progress bar */}
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/60 mb-1.5">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    cycleProgress.canClaim
                      ? 'bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-400'
                      : 'bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400'
                  }`}
                  style={{ width: `${Math.max(4, cycleProgress.progressPercent)}%` }}
                />
              </div>

              <div className="text-[10px] text-slate-300 flex items-center justify-between font-medium">
                <span>Next Streak:</span>
                <span className={`font-mono font-bold ${cycleProgress.canClaim ? 'text-emerald-300' : 'text-white'}`}>
                  {cycleProgress.canClaim ? `Claim Day ${currentStreak + 1}!` : cycleProgress.formattedRemaining}
                </span>
              </div>
            </div>
            {/* Tooltip Arrow */}
            <div className="w-2.5 h-2.5 bg-slate-900/95 border-r border-b border-slate-700/80 rotate-45 ml-auto mr-6 -mt-1.5" />
          </div>

          <div
            ref={badgeRef}
            id="floating-streak-badge"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            role="button"
            tabIndex={0}
            title={`${userTier.emoji} ${currentStreak} Day Streak (${userTier.name}) • 24h Progress: ${cycleProgress.progressPercent}% (${cycleProgress.formattedRemaining}) • Drag to move, Click to view Streak Hub`}
            className={`relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr ${userTier.gradient} text-white shadow-xl ${userTier.glowColor} hover:shadow-2xl border-2 ${userTier.borderColor} backdrop-blur-md transition-all ${
              isDraggingActive 
                ? 'cursor-grabbing scale-110 shadow-2xl' 
                : isNewlyAchievedPulse
                ? `cursor-grab scale-105 ring-4 ${userTier.ringColor} ring-offset-2 ring-offset-slate-900 animate-pulse shadow-2xl`
                : 'cursor-grab hover:scale-105 active:scale-95'
            }`}
          >
            {/* 24-Hour Circular SVG Progress Ring (pixel-centered around badge) */}
            <svg 
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[66px] h-[66px] -rotate-90 pointer-events-none overflow-visible z-10"
              viewBox="0 0 68 68"
            >
              <defs>
                <linearGradient id="streak24hProgressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={cycleProgress.canClaim ? '#34D399' : '#38BDF8'} />
                  <stop offset="50%" stopColor={cycleProgress.canClaim ? '#FBBF24' : '#F59E0B'} />
                  <stop offset="100%" stopColor={cycleProgress.canClaim ? '#10B981' : '#10B981'} />
                </linearGradient>
              </defs>
              <circle
                cx="34"
                cy="34"
                r="31"
                fill="none"
                stroke="rgba(0, 0, 0, 0.45)"
                strokeWidth="3.5"
              />
              <circle
                cx="34"
                cy="34"
                r="31"
                fill="none"
                stroke="rgba(255, 255, 255, 0.25)"
                strokeWidth="2.5"
              />
              <circle
                cx="34"
                cy="34"
                r="31"
                fill="none"
                stroke="url(#streak24hProgressGradient)"
                strokeWidth="3.5"
                strokeDasharray={194.78}
                strokeDashoffset={194.78 - (194.78 * cycleProgress.progressPercent) / 100}
                strokeLinecap="round"
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>

            {/* Inner Surrounded Circular Border */}
            <div className="absolute inset-1 rounded-full border border-white/40 dark:border-white/20 pointer-events-none" />

            {/* Dynamic Tier Streak Icon */}
            <div className="relative flex flex-col items-center justify-center">
              <StreakTierIcon tier={userTier} size="lg" animate={true} className="text-white fill-white/80 drop-shadow-md" />
            </div>

            {/* Floating Number Badge at top-right (clear of bottom progress pill) */}
            <div className="absolute -top-2 -right-2 px-1.5 py-0.5 min-w-[22px] h-[22px] bg-slate-950/95 text-white font-mono font-black text-[11px] rounded-full border border-white/50 flex items-center justify-center shadow-lg z-20">
              {currentStreak}
            </div>

            {/* Learned Today Check Indicator at top-left (clear of bottom progress pill) */}
            {isStudiedToday && (
              <div className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px] font-bold shadow-md border-2 border-slate-900 z-20">
                ✓
              </div>
            )}
          </div>

          {/* Cleanly spaced 24-Hour Progress Mini Pill underneath circle (never clips or overlaps ring) */}
          <div className="mt-2 flex flex-col items-center pointer-events-none select-none max-w-[84px]">
            <div className="w-[62px] h-1.5 bg-slate-950/90 backdrop-blur-md rounded-full p-0.5 border border-white/40 shadow-md overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-700 ${
                  cycleProgress.canClaim
                    ? 'bg-gradient-to-r from-emerald-400 to-amber-300 animate-pulse'
                    : 'bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400'
                }`}
                style={{ width: `${Math.max(6, cycleProgress.progressPercent)}%` }}
              />
            </div>
            <span
              className={`text-[8.5px] font-mono font-black px-1.5 py-0.5 rounded-md shadow-md mt-1 border whitespace-nowrap max-w-full truncate ${
                cycleProgress.canClaim
                  ? 'bg-emerald-500 text-slate-950 border-white'
                  : 'text-white bg-slate-950/90 border-white/20'
              }`}
            >
              {cycleProgress.canClaim ? '24h Ready' : `${cycleProgress.progressPercent}% • 24h`}
            </span>
          </div>
        </div>
      </div>
      )}

      {/* Streak Increase Celebration Modal */}
      <AnimatePresence>
        {celebrationModal?.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-amber-200 dark:border-amber-900/60 text-center overflow-hidden"
            >
              {/* Confetti Glow Background */}
              <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-amber-400/20 to-transparent pointer-events-none" />
              
              <div className={`relative mx-auto w-20 h-20 rounded-2xl bg-gradient-to-tr ${userTier.gradient} flex items-center justify-center shadow-lg mb-4 animate-bounce`}>
                <StreakTierIcon tier={userTier} size="2xl" animate={true} className="text-white fill-white/80" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                <span>{userTier.emoji}</span>
                <span>{userTier.name} Tier</span>
              </div>

              <h3 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mb-1">
                Streak Extended!
              </h3>
              
              <p className="text-base font-bold text-amber-600 dark:text-amber-400 mb-2">
                You&apos;re now on a {celebrationModal.streakCount} Day Streak!
              </p>

              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 font-medium">
                Keep learning! 🚀 Your daily streak never resets — every study day unlocks higher streak icon tiers.
              </p>

              {celebrationModal.milestone && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900/50 mb-5 flex items-center justify-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                  <Trophy className="w-4 h-4 text-amber-600" />
                  <span>Unlocked {celebrationModal.milestone}-Day Milestone Reward!</span>
                </div>
              )}

              <button
                onClick={() => {
                  setCelebrationModal(null);
                  setIsOpen(true);
                }}
                className={`w-full py-3 bg-gradient-to-r ${userTier.gradient} text-white rounded-xl font-bold text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-2`}
              >
                <span>View Streak Hub & Icons</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Streak Hub Modal / Dialog */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col"
            >
              {/* Header Hero Banner with Dynamic Tier Gradient (compact so scrollable body has generous room) */}
              <div className={`relative p-4 sm:p-5 bg-gradient-to-br ${activeBoardTier.gradient} text-white overflow-hidden shrink-0 transition-all duration-500`}>
                <motion.div
                  animate={{ rotate: 360, scale: [1, 1.08, 1] }}
                  transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
                  className="absolute -top-16 -right-16 w-64 h-64 bg-white/15 rounded-full blur-3xl pointer-events-none"
                />
                <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-black/15 rounded-full blur-2xl pointer-events-none" />

                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AnimatedStreakLevelCrest
                      tier={activeBoardTier}
                      size="md"
                      isUnlocked={currentStreak >= activeBoardTier.minDays}
                      isCurrent={activeBoardTier.id === userTier.id}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xl sm:text-2xl font-black tracking-tight font-mono tabular-nums">
                          {activeBoardTier.emoji} {currentStreak} Day Streak
                        </h2>
                        {isStudiedToday && (
                          <span className="px-2 py-0.5 bg-emerald-500/90 text-white text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1 shadow-xs whitespace-nowrap">
                            <CheckCircle2 className="w-3 h-3" /> Done Today
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="px-2 py-0.5 bg-black/25 text-white rounded-md text-[11px] font-black tracking-wider uppercase backdrop-blur-xs">
                          {activeBoardTier.boardTitle}
                        </span>
                        <span className="text-xs text-white/90 font-medium">
                          Level {activeBoardTier.tierRank} of {STREAK_TIERS.length} • 24h Cycle: {cycleProgress.canClaim ? 'Ready!' : cycleProgress.formattedRemaining}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Header Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setSoundEnabled(!soundEnabled)}
                      title={soundEnabled ? 'Mute Sounds' : 'Enable Sounds'}
                      className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={handleShare}
                      title="Share Streak"
                      className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setIsOpen(false)}
                      title="Close"
                      className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress towards Next Tier */}
                <div className="mt-3.5 pt-3 border-t border-white/20">
                  <div className="flex flex-wrap justify-between items-center gap-1 text-xs font-semibold mb-1.5">
                    <span className="text-white/95 flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-yellow-200 shrink-0" /> 
                      {tierProgress.nextTier 
                        ? `Next Icon Tier: ${tierProgress.nextTier.emoji} ${tierProgress.nextTier.name} (${tierProgress.daysToNext}d left)`
                        : `Max Tier Unlocked: ${userTier.emoji} ${userTier.name}`
                      }
                    </span>
                    <span className="font-mono text-yellow-200 shrink-0">{tierProgress.percentage}%</span>
                  </div>
                  <div className="w-full h-2 bg-black/25 rounded-full overflow-hidden p-0.5">
                    <div 
                      className="h-full bg-gradient-to-r from-yellow-300 via-white to-yellow-200 rounded-full transition-all duration-500 shadow-xs"
                      style={{ width: `${tierProgress.percentage}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Toast Feedback */}
              {claimStatusMsg && (
                <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900/50 px-4 py-2 text-center text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2 animate-fadeIn">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>{claimStatusMsg}</span>
                </div>
              )}

              {/* Navigation Tabs */}
              <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-3 shrink-0 overflow-x-auto">
                <button
                  onClick={() => setActiveTab('weekly')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'weekly'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <CalendarIcon className="w-4 h-4" />
                  <span>Weekly & Stats</span>
                </button>
                <button
                  onClick={() => setActiveTab('tiers')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'tiers'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                  <span>9 Board Levels ({userTier.levelLabel})</span>
                </button>
                <button
                  onClick={() => setActiveTab('roadmap')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'roadmap'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                  <span>Milestones</span>
                </button>
                <button
                  onClick={() => setActiveTab('calendar')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'calendar'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  <span>30-Day Heatmap</span>
                </button>
                <button
                  onClick={() => setActiveTab('leaderboard')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'leaderboard'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Leaderboard</span>
                </button>
                <button
                  onClick={() => setActiveTab('guide')}
                  className={`flex items-center gap-1.5 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === 'guide'
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Info className="w-4 h-4" />
                  <span>No-Reset Policy</span>
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
                {/* TAB 1: WEEKLY VIEW & STATS */}
                {activeTab === 'weekly' && (
                  <div className="space-y-5">
                    {/* Active Streak Tier Highlight Card + Interactive 9-Level Selector */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 text-white border border-slate-700 shadow-md">
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3">
                          <AnimatedStreakLevelCrest
                            tier={activeBoardTier}
                            size="sm"
                            isUnlocked={currentStreak >= activeBoardTier.minDays}
                            isCurrent={activeBoardTier.id === userTier.id}
                          />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-base font-black tracking-tight">
                                {activeBoardTier.emoji} {activeBoardTier.boardTitle}
                              </span>
                              <span className="px-2 py-0.5 bg-white/20 text-white text-[10px] font-black uppercase rounded">
                                Level {activeBoardTier.tierRank}/9
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 font-medium mt-0.5">
                              {activeBoardTier.title} • {activeBoardTier.perk}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => setActiveTab('tiers')}
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <span>All 9 Levels</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Automatic 9-Level Study Streak Progression Strip (Read-Only) */}
                      <div className="my-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                          <span>Automatic Streak Icon Progression</span>
                          <span>Auto-upgrades on level up</span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
                          {STREAK_TIERS.map((t) => {
                            const unlocked = currentStreak >= t.minDays;
                            const isCurrentTier = userTier.id === t.id;
                            return (
                              <div
                                key={t.id}
                                className={`py-1.5 px-1 rounded-xl border text-center transition-all flex flex-col items-center select-none ${
                                  isCurrentTier
                                    ? `bg-gradient-to-b ${t.gradient} text-white border-white shadow-md`
                                    : unlocked
                                    ? 'bg-slate-800/90 border-emerald-500/50 text-white'
                                    : 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-65'
                                }`}
                                title={`${t.boardTitle} (${t.minDays}+ Days) — ${isCurrentTier ? 'Active Level' : unlocked ? 'Unlocked' : 'Locked'}`}
                              >
                                <span className="text-xs leading-none">{t.emoji}</span>
                                <span className="text-[9px] font-mono font-extrabold mt-0.5">
                                  L{t.tierRank}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Tier progress bar */}
                      <div className="space-y-1.5 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap justify-between items-center gap-1 text-[11px] font-semibold text-slate-300">
                          <span>Progress to Next Study Streak Board Level:</span>
                          <span className="font-mono text-yellow-400">
                            {tierProgress.nextTier
                              ? `${tierProgress.daysToNext} days to ${tierProgress.nextTier.levelLabel} (${tierProgress.nextTier.name})`
                              : 'Maximum Level 9 Mastered!'}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${tierProgress.percentage}%` }}
                            transition={{ duration: 0.65 }}
                            className={`h-full bg-gradient-to-r ${activeBoardTier.gradient} rounded-full`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Animated Weekly Study Streak Board View */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CalendarIcon className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Weekly Study Streak Board ({activeBoardTier.levelLabel})</span>
                        </h3>
                        <span className="text-xs text-slate-500 font-medium">Mon – Sun</span>
                      </div>

                      <div className="overflow-x-auto pb-1 -mx-1 px-1">
                        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 min-w-[420px]">
                        {currentWeek.map((day, idx) => (
                          <motion.div
                            key={`${day.dateStr}-${activeBoardTier.id}`}
                            initial={{ opacity: 0, y: 12, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.35, delay: idx * 0.04 }}
                            whileHover={{ y: -3, scale: 1.03 }}
                            className={`flex flex-col items-center justify-between p-2.5 sm:p-3 rounded-xl border text-center transition-all ${
                              day.completed
                                ? `bg-gradient-to-b ${activeBoardTier.gradient} text-white border-white/40 shadow-md`
                                : day.isToday
                                ? 'bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 text-amber-800 dark:text-amber-200 font-bold'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <span className="text-xs font-bold uppercase">{day.dayName}</span>
                            <div className="my-1.5">
                              {day.completed ? (
                                <motion.span
                                  initial={{ scale: 0 }}
                                  animate={{ scale: [0, 1.25, 1] }}
                                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/25 text-white font-bold text-sm shadow-xs"
                                >
                                  {activeBoardTier.emoji}
                                </motion.span>
                              ) : (
                                <span
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-base font-bold ${
                                    day.isToday
                                      ? 'border-2 border-dashed border-amber-400 text-amber-500'
                                      : 'text-slate-300 dark:text-slate-600'
                                  }`}
                                >
                                  ○
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-medium opacity-85">
                              {day.shortDate.split(' ')[1]}
                            </span>
                          </motion.div>
                        ))}
                        </div>
                      </div>
                    </div>

                    {/* 24-Hour Streak Increment Detailed Tracker */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white border border-slate-700/80 shadow-md">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                            cycleProgress.canClaim 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/40' 
                              : 'bg-amber-500/20 text-amber-400 border border-amber-400/40'
                          }`}>
                            <Clock className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-white flex items-center gap-2">
                              <span>24-Hour Streak Increment Tracker</span>
                              {cycleProgress.canClaim ? (
                                <span className="px-2 py-0.5 bg-emerald-500 text-white text-[10px] font-black rounded-full uppercase tracking-wider animate-pulse">
                                  Ready
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-bold rounded-md font-mono">
                                  {cycleProgress.formattedRemaining}
                                </span>
                              )}
                            </h4>
                            <p className="text-xs text-slate-300 mt-0.5">
                              {cycleProgress.canClaim 
                                ? `24h mark achieved! Day ${currentStreak + 1} is ready to be locked in.` 
                                : `Visual indicator of elapsed time towards your next streak increment.`}
                            </p>
                          </div>
                        </div>

                        <div className="text-right sm:text-right">
                          <span className="text-2xl font-black font-mono text-amber-300">
                            {cycleProgress.progressPercent}%
                          </span>
                          <span className="text-[11px] text-slate-400 block font-medium">to Day {currentStreak + 1}</span>
                        </div>
                      </div>

                      {/* Visual progress bar */}
                      <div className="space-y-1.5 pt-1">
                        <div className="w-full h-3 bg-slate-950/80 rounded-full overflow-hidden p-0.5 border border-slate-700">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              cycleProgress.canClaim
                                ? 'bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-400 animate-pulse'
                                : 'bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400'
                            }`}
                            style={{ width: `${Math.max(4, cycleProgress.progressPercent)}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-slate-400 font-medium">
                          <span>0h (Cycle Started)</span>
                          <span>12h (Halfway)</span>
                          <span className={cycleProgress.canClaim ? 'text-emerald-400 font-bold' : ''}>
                            24h Mark {cycleProgress.canClaim ? '(Completed! ✨)' : ''}
                          </span>
                        </div>
                      </div>

                      {/* Info grid */}
                      <div className="mt-3.5 pt-3 border-t border-slate-700/60 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/40">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">Status:</span>
                          <span className={`font-semibold ${cycleProgress.canClaim ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {cycleProgress.canClaim 
                              ? `Ready to increment to Day ${currentStreak + 1}!` 
                              : `${cycleProgress.hours}h ${cycleProgress.minutes}m ${cycleProgress.seconds}s remaining`}
                          </span>
                        </div>
                        <div className="bg-slate-800/60 p-2.5 rounded-xl border border-slate-700/40">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">How to Claim:</span>
                          <span className="text-slate-200">
                            Ask AI Tutor, Take Quiz, or Start Study Timer
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Statistics Cards */}
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                        Learning Statistics
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-900/40 flex items-center gap-3.5">
                          <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${userTier.gradient} flex items-center justify-center text-white`}>
                            <StreakTierIcon tier={userTier} size="md" />
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Current Streak</span>
                            <p className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono">{currentStreak} Days</p>
                          </div>
                        </div>

                        <div className="p-4 bg-orange-50 dark:bg-orange-950/30 rounded-2xl border border-orange-200 dark:border-orange-900/40 flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-orange-500/15 flex items-center justify-center text-orange-600 dark:text-orange-400">
                            <Trophy className="w-5 h-5" />
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Longest Streak</span>
                            <p className="text-xl font-black text-orange-600 dark:text-orange-400 font-mono">{highestStreak} Days</p>
                          </div>
                        </div>

                        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-900/40 flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                            <Sparkles className="w-5 h-5" />
                          </div>
                          <div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Learning Days</span>
                            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">{totalLearningDays}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: 9 STUDY STREAK BOARD LEVELS ROADMAP (AUTOMATIC PROGRESSION) */}
                {activeTab === 'tiers' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Crown className="w-4 h-4 text-amber-500" />
                          <span>9 Study Streak Board Levels &amp; Animated Crests</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Your streak icon and Study Streak Board update automatically as your streak levels up.
                        </p>
                      </div>
                      <StreakBadgePill streakCount={currentStreak} size="sm" showTitle={true} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {STREAK_TIERS.map((tier, idx) => {
                        const isCurrent = userTier.id === tier.id;
                        const isUnlocked = currentStreak >= tier.minDays;
                        const daysRemaining = Math.max(0, tier.minDays - currentStreak);

                        return (
                          <motion.div
                            key={tier.id}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.35, delay: idx * 0.04 }}
                            className={`relative p-4 rounded-2xl border-2 transition-all overflow-hidden ${
                              isCurrent
                                ? `bg-gradient-to-br ${tier.boardBgGradient} ${tier.boardCardBorder} shadow-lg`
                                : isUnlocked
                                ? 'bg-white dark:bg-slate-800/80 border-emerald-200/80 dark:border-emerald-800/50'
                                : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/70 opacity-80'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <AnimatedStreakLevelCrest
                                tier={tier}
                                size="sm"
                                isUnlocked={isUnlocked}
                                isCurrent={isCurrent}
                              />

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                                    {tier.emoji} {tier.boardTitle}
                                  </span>
                                  {isCurrent && (
                                    <span className="px-2 py-0.5 bg-amber-500 text-white font-black text-[10px] rounded-full uppercase tracking-wider shadow-xs whitespace-nowrap shrink-0">
                                      Active Level
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                                  {tier.title} ({tier.minDays === 0 ? '0–2' : tier.maxDays ? `${tier.minDays}–${tier.maxDays}` : '365+'} Days)
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                  {tier.description}
                                </p>
                                <div className="mt-2 text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 shrink-0" />
                                  <span>{tier.perk} • {tier.creditBonusLabel}</span>
                                </div>

                                {/* Status Footer */}
                                <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[11px]">
                                  {isCurrent ? (
                                    <span className="font-bold text-amber-600 dark:text-amber-400">
                                      Active Icon (Auto-Upgrades)
                                    </span>
                                  ) : isUnlocked ? (
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" /> Level Completed
                                    </span>
                                  ) : (
                                    <span className="font-bold text-slate-400 flex items-center gap-1">
                                      <Lock className="w-3 h-3" /> Unlocks in {daysRemaining} days
                                    </span>
                                  )}

                                  <span className="text-slate-400 text-[10px] uppercase font-mono font-bold">
                                    Level {tier.tierRank}/9
                                  </span>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 2: MILESTONES */}
                {activeTab === 'roadmap' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        Permanent Milestones ({STREAK_MILESTONES.filter(m => currentStreak >= m.days).length}/{STREAK_MILESTONES.length} Completed)
                      </h3>
                      <span className="text-xs text-slate-500">
                        Milestones are permanently preserved
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {STREAK_MILESTONES.map((milestone) => {
                        const isUnlocked = currentStreak >= milestone.days;
                        const isClaimed = (streak.claimedMilestones || []).includes(milestone.days);
                        const isNext = !isUnlocked && nextMilestone?.days === milestone.days;

                        return (
                          <div
                            key={milestone.days}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
                              isClaimed
                                ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40 text-emerald-900 dark:text-emerald-300'
                                : isUnlocked
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/60 shadow-xs'
                                : isNext
                                ? 'bg-white dark:bg-slate-800 border-amber-200 dark:border-amber-900/40'
                                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="text-2xl shrink-0 p-1.5 bg-white dark:bg-slate-800 rounded-xl shadow-2xs border border-slate-100 dark:border-slate-700">
                                {milestone.badge}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                                    {milestone.title}
                                  </h4>
                                  <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-[11px] font-mono font-bold whitespace-nowrap">
                                    {milestone.days} Days
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {milestone.description}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0 flex items-center gap-2">
                              {isClaimed ? (
                                <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 px-3 py-1.5 bg-emerald-100/70 dark:bg-emerald-900/40 rounded-xl">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Completed (+{milestone.rewardCredits})
                                </span>
                              ) : isUnlocked ? (
                                <button
                                  onClick={() => handleClaim(milestone.days)}
                                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 active:scale-95 transition-all"
                                >
                                  <Gift className="w-3.5 h-3.5" /> Claim +{milestone.rewardCredits} Cr
                                </button>
                              ) : (
                                <span className="flex items-center gap-1 text-xs font-medium text-slate-400 dark:text-slate-500 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <Lock className="w-3 h-3" /> +{milestone.rewardCredits} Cr
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 3: 30-DAY HEATMAP */}
                {activeTab === 'calendar' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                        30-Day Activity Heatmap
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Every day you generate study materials, solve homework, or chat with SJ Tutor AI extends your streak.
                      </p>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
                        {last30Days.map((day) => (
                          <div
                            key={day.dateStr}
                            title={`${day.dateStr}: ${day.completed ? 'Studied 🔥' : 'No activity'}`}
                            className={`flex flex-col items-center justify-center p-2 rounded-xl border text-center transition-all ${
                              day.completed
                                ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white border-amber-600 shadow-xs'
                                : day.isToday
                                ? 'bg-amber-50 dark:bg-amber-950/40 border-dashed border-amber-400 text-amber-700 dark:text-amber-300 font-bold'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <span className="text-[10px] uppercase font-bold opacity-75">{day.dayOfWeek}</span>
                            <span className="text-sm font-black font-mono">{day.dayNum}</span>
                            <span className="text-[10px] mt-0.5">
                              {day.completed ? '🔥' : day.isToday ? 'Today' : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: LEADERBOARD */}
                {activeTab === 'leaderboard' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        Top SJ Tutor AI Scholars
                      </h3>
                      <span className="text-xs text-slate-500">Live community standings</span>
                    </div>

                    {loadingLeaderboard ? (
                      <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                        <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs">Loading streak champions...</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {leaderboard.length === 0 ? (
                          <div className="p-6 text-center text-slate-400 text-xs bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
                            Be the first on the leaderboard! Start learning today.
                          </div>
                        ) : (
                          leaderboard.map((item, index) => {
                            const isMe = item.uid === streak.uid;
                            return (
                              <div
                                key={item.uid}
                                className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                                  isMe
                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 shadow-xs'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div className="w-7 text-center font-black text-sm text-slate-500 dark:text-slate-400 font-mono shrink-0">
                                    {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                                  </div>
                                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-xs overflow-hidden shrink-0">
                                    {item.photoURL ? (
                                      <img src={item.photoURL} alt={item.displayName} className="w-full h-full object-cover" />
                                    ) : (
                                      item.displayName.charAt(0).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                        {item.displayName}
                                      </span>
                                      {isMe && (
                                        <span className="px-1.5 py-0.2 bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200 text-[10px] font-bold rounded shrink-0">
                                          You
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-slate-400">
                                      High Record: {item.highestStreak} Days
                                    </span>
                                  </div>
                                </div>

                                <div className="shrink-0 ml-2">
                                  <StreakBadgePill streakCount={item.currentStreak} size="sm" />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: NO RESET POLICY */}
                {activeTab === 'guide' && (
                  <div className="space-y-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 rounded-2xl border border-amber-200 dark:border-amber-900/40">
                      <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200 flex items-center gap-1.5 mb-1">
                        <Zap className="w-4 h-4 text-amber-600" /> The SJ Tutor AI No-Reset Policy
                      </h4>
                      <p>
                        Your streak represents your cumulative learning commitment and will <strong>NEVER reset to 0</strong>. If you miss a day, your progress is kept safe. Every new day you study, your streak continues to grow!
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h5 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                        Activities That Extend Your Streak (+1):
                      </h5>
                      <ul className="space-y-1.5 list-disc list-inside text-slate-600 dark:text-slate-400 pl-1">
                        <li>Generating study summaries, notes, or flashcards</li>
                        <li>Completing an interactive quiz or homework problem</li>
                        <li>Interactive voice or chat sessions with SJ Tutor AI</li>
                        <li>Conducting focus sessions with the Study Timer</li>
                      </ul>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <h5 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                        Permanent Milestone Badges:
                      </h5>
                      <p className="text-slate-500 dark:text-slate-400">
                        Once you achieve a milestone (7, 14, 30, 50, 100, 365 days), it remains permanently unlocked with bonus learning credits.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Permanent streak protection enabled</span>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default FloatingStreakWidget;
