import React, { useState, useEffect } from 'react';
import { QuizQuestion } from '../types';
import { 
  CheckCircle, XCircle, ArrowRight, ArrowLeft, RefreshCw, Facebook, 
  Send, MessageCircle, Link, Share2, X, Trophy, Check, 
  Copy, Download, Timer, Sparkles, Award, ShieldAlert, Star,
  Coins, TrendingUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ExportModal } from './ExportModal';
import confetti from 'canvas-confetti';
import { useNotifications } from './NotificationContext';
import { useGamification } from './GamificationContext';
import { ClientLearningEventResponse } from '../services/gamificationService';

interface QuizViewProps {
  questions: QuizQuestion[];
  onReset: () => void;
  onComplete?: (score: number) => void;
  existingScore?: number;
  isViewingShared?: boolean;
  onAddToMyList?: () => void;
  isAddedToList?: boolean;
  onSharePublicLink?: (type: string, title: string, content: any, customScore?: number) => Promise<void> | void;
  subject?: string;
  chapterName?: string;
  gradeClass?: string;
  board?: string;
  difficulty?: string;
  isTimedMock?: boolean;
  userId?: string;
  userDisplayName?: string;
  activeDailyTaskId?: string | null;
  onDailyTaskCompleted?: (taskId: string) => void;
  onSaveScore?: (finalScore: number) => Promise<void> | void;
}

const LOADING_STEPS = [
  "Understanding your topic...",
  "Preparing questions...",
  "Generating answer options...",
  "Reviewing quiz accuracy...",
  "Your quiz is ready!"
];

const QuizView: React.FC<QuizViewProps> = ({ 
  questions, 
  onReset, 
  onComplete, 
  existingScore,
  isViewingShared = false,
  onAddToMyList,
  isAddedToList = false,
  onSharePublicLink,
  subject,
  chapterName,
  gradeClass,
  board,
  isTimedMock = false,
  userId,
  userDisplayName,
  activeDailyTaskId,
  onDailyTaskCompleted,
  onSaveScore,
}) => {
  const { triggerToast } = useNotifications();
  const {
    profile: gamificationProfile,
    levelInfo,
    recordLearningEvent,
    setQuizOrExamActive,
  } = useGamification();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [userAnswers, setUserAnswers] = useState<(number | null)[]>(() => new Array(questions.length).fill(null));
  const [score, setScore] = useState(0);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [localSaved, setLocalSaved] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSharingPublic, setIsSharingPublic] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [rewardResult, setRewardResult] = useState<ClientLearningEventResponse | null>(null);
  const [incompleteQuizNotice, setIncompleteQuizNotice] = useState<string | null>(null);
  const [quizSessionKey] = useState(
    () => `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const handleSharePublicLinkClick = async () => {
    if (isSharingPublic) return;
    setIsSharingPublic(true);
    try {
      if (onSharePublicLink) {
        const title = questions[0]?.question ? `Quiz: ${questions[0].question.substring(0, 35)}...` : 'AI Quiz Challenge';
        const quizPayload = {
          questions,
          userScore: score,
          totalQuestions: questions.length,
          percentage: questions.length > 0 ? Math.round((score / questions.length) * 100) : 0,
          userAnswers,
          quizCompleted: true,
          completedAt: Date.now()
        };
        await onSharePublicLink('quiz', title, quizPayload, score);
      }
    } catch (err) {
      console.error("Error inside QuizView handleSharePublicLinkClick:", err);
    } finally {
      setIsSharingPublic(false);
    }
  };

  // Loading screen states
  const [quizLoading, setQuizLoading] = useState(existingScore === undefined);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Result screen counting states
  const [countedScore, setCountedScore] = useState(0);
  const [ringProgress, setRingProgress] = useState(0);

  const handleSaveClick = async () => {
    if (localSaved) return;
    setLocalSaved(true);
    setShowResultModal(false);
    setQuizOrExamActive(false);
    if (onSaveScore) {
      await onSaveScore(score);
    } else if (onAddToMyList) {
      onAddToMyList();
    }
  };

  // 1. INTRO QUIZ LOADING SCREEN (ONLY IF NEW QUIZ)
  useEffect(() => {
    if (quizLoading) {
      const duration = 1800;
      const intervalTime = duration / LOADING_STEPS.length;

      const stepInterval = setInterval(() => {
        setLoadingStepIdx((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
      }, intervalTime);

      const progressInterval = setInterval(() => {
        setLoadingProgress((prev) => {
          if (prev >= 100) {
            clearInterval(progressInterval);
            return 100;
          }
          return prev + 2;
        });
      }, 30);

      const timeout = setTimeout(() => {
        setQuizLoading(false);
        clearInterval(stepInterval);
        clearInterval(progressInterval);
      }, duration);

      return () => {
        clearInterval(stepInterval);
        clearInterval(progressInterval);
        clearTimeout(timeout);
      };
    }
  }, [quizLoading]);

  // Initialize view if there's an existing score (viewing history)
  useEffect(() => {
    if (existingScore !== undefined) {
      setScore(existingScore);
      setQuizCompleted(true);
      setShowResultModal(true);
    }
  }, [existingScore]);

  // Pause non-essential celebration popups while actively taking a quiz or mock exam
  useEffect(() => {
    const active = !quizCompleted && !quizLoading && existingScore === undefined;
    setQuizOrExamActive(active);
    return () => {
      setQuizOrExamActive(false);
    };
  }, [quizCompleted, quizLoading, existingScore, setQuizOrExamActive]);

  // Elapsed timer during active quiz
  useEffect(() => {
    if (quizCompleted || quizLoading || existingScore !== undefined) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quizCompleted, quizLoading, existingScore]);

  // 2. RESULT COUNTING ANIMATION & CONFETTI
  useEffect(() => {
    if (showResultModal) {
      const finalPercentage = Math.round((score / Math.max(1, questions.length)) * 100);
      
      setCountedScore(0);
      setRingProgress(0);

      let currentCount = 0;
      const countDuration = 1200;
      const stepTime = Math.max(Math.floor(countDuration / (score || 1)), 40);
      
      const countInterval = setInterval(() => {
        if (score === 0) {
          clearInterval(countInterval);
          return;
        }
        currentCount += 1;
        if (currentCount >= score) {
          setCountedScore(score);
          clearInterval(countInterval);
        } else {
          setCountedScore(currentCount);
        }
      }, stepTime);

      const ringTimer = setTimeout(() => {
        setRingProgress(finalPercentage);
      }, 100);

      const hasEnhancedCelebration =
        gamificationProfile?.equippedRewards?.celebration_style === 'reward_celebration_animations';

      if (finalPercentage >= 80 || (hasEnhancedCelebration && finalPercentage >= 50)) {
        const confettiTimer = setTimeout(() => {
          confetti({
            particleCount: hasEnhancedCelebration ? 190 : 150,
            spread: hasEnhancedCelebration ? 105 : 80,
            origin: { y: 0.6 },
            colors: hasEnhancedCelebration
              ? ['#F59E0B', '#FBBF24', '#4F46E5', '#38BDF8', '#10B981']
              : ['#2563EB', '#7C3AED', '#06B6D4', '#10B981'],
          });
        }, 400);
        return () => {
          clearInterval(countInterval);
          clearTimeout(ringTimer);
          clearTimeout(confettiTimer);
        };
      }

      return () => {
        clearInterval(countInterval);
        clearTimeout(ringTimer);
      };
    }
  }, [showResultModal, score, questions.length]);

  const currentQuestion = questions[currentIndex];

  const handleOptionSelect = (optionIndex: number) => {
    if (quizCompleted) return;
    const newAnswers = [...userAnswers];
    newAnswers[currentIndex] = optionIndex;
    setUserAnswers(newAnswers);
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setSlideDirection(-1);
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setSlideDirection(1);
      setCurrentIndex((prev) => prev + 1);
    } else {
      const finalScore = userAnswers.reduce((acc, ans, idx) => {
        return ans === questions[idx]?.correctAnswerIndex ? acc + 1 : acc;
      }, 0);
      setScore(finalScore);
      setQuizCompleted(true);
      setShowResultModal(true);
      setQuizOrExamActive(false);

      if (existingScore === undefined) {
        const answeredCount = userAnswers.filter((ans) => ans !== null).length;

        if (questions.length > 0 && answeredCount === questions.length) {
          setIncompleteQuizNotice(null);
          const missedTopics = questions
            .filter((q, idx) => userAnswers[idx] !== q.correctAnswerIndex)
            .slice(0, 3)
            .map((q) => q.question.slice(0, 60));

          void recordLearningEvent({
            uid: userId,
            displayName: userDisplayName,
            grade: gradeClass,
            board,
            activityType: 'quiz_complete',
            idempotencyKey: quizSessionKey,
            subject: subject || 'General Study',
            chapter: chapterName || 'Interactive Quiz',
            totalQuestions: questions.length,
            answeredQuestions: answeredCount,
            correctAnswers: finalScore,
            durationSeconds: Math.max(5, elapsedSeconds),
            weakTopics: missedTopics,
            isTimedMock: isTimedMock || (gradeClass?.includes('10') ?? false) || (gradeClass?.includes('12') ?? false),
            goalId: activeDailyTaskId || undefined,
          }).then((res) => {
            if (res) {
              setRewardResult(res);
              if (activeDailyTaskId && (res.success || res.duplicate)) {
                onDailyTaskCompleted?.(activeDailyTaskId);
              }
            }
          });
        } else {
          setIncompleteQuizNotice(
            `Answer all ${questions.length} questions to earn XP & Coins (${answeredCount}/${questions.length} answered).`
          );
        }
      }

      if (onComplete) {
        onComplete(finalScore);
      }
    }
  };

  // Allow choosing options via keyboard letters (A, B, C, D) in addition to mouse clicks
  useEffect(() => {
    if (quizCompleted || showResultModal || isExportOpen) return;

    const handleQuizKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      const optionCount = currentQuestion?.options?.length ?? 0;

      // Map A, B, C, D (or up to optionCount) -> 0, 1, 2, 3...
      if (key.length === 1 && key >= 'A' && key <= 'Z') {
        const optionIdx = key.charCodeAt(0) - 65;
        if (optionIdx >= 0 && optionIdx < optionCount) {
          e.preventDefault();
          handleOptionSelect(optionIdx);
          return;
        }
      }

      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        handlePrevious();
      } else if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        e.preventDefault();
        handleNext();
      } else if (
        e.key === 'Enter' &&
        target?.tagName !== 'BUTTON' &&
        target?.tagName !== 'A' &&
        userAnswers[currentIndex] !== null
      ) {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', handleQuizKeyDown);
    return () => window.removeEventListener('keydown', handleQuizKeyDown);
  }, [
    quizCompleted,
    showResultModal,
    isExportOpen,
    currentIndex,
    currentQuestion,
    questions.length,
    userAnswers,
  ]);

  const handleShare = (platform: string) => {
    const text = `I scored ${score}/${questions.length} on my SJ Tutor AI Quiz! 🎓`;
    const shareUrl = `${window.location.origin}?share=quiz`;
    const shareTextWithLink = `${text}\nCheck it out here: ${shareUrl}`;
    
    let url = '';
    switch(platform) {
      case 'whatsapp':
        url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareTextWithLink)}`;
        break;
      case 'facebook':
        url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(text)}`;
        break;
      case 'telegram':
        url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
        break;
      case 'copy':
        navigator.clipboard.writeText(shareTextWithLink).then(() => {
          triggerToast('Quiz Score Copied! 📋', 'Your quiz challenge details and score were copied to clipboard.', 'Quiz Updates');
        }).catch(() => {
          triggerToast('Copy Failed', 'Could not copy quiz score to clipboard.', 'Important Alerts');
        });
        return;
    }
    
    if (url) {
      window.open(url, '_blank');
    }
  };

  if (!Array.isArray(questions) || questions.length === 0 || !currentQuestion) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-slate-200 dark:border-slate-800 p-8 text-center">
        <p className="text-slate-700 dark:text-slate-200 font-semibold mb-4">
          Unable to load quiz questions. Please generate a new quiz.
        </p>
        <button
          onClick={onReset}
          className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-sm transition"
        >
          Back to Quiz Creator
        </button>
      </div>
    );
  }

  // ==========================================
  // RENDER: QUIZ INITIAL LOADING SCREEN
  // ==========================================
  if (quizLoading) {
    const particles = Array.from({ length: 12 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 3 + 1.5,
    }));

    return (
      <div className="relative p-8 sm:p-12 bg-gradient-to-tr from-slate-950 via-slate-900 to-blue-950 text-white rounded-[24px] border border-slate-800 shadow-2xl min-h-[480px] max-h-[85vh] flex flex-col items-center justify-center overflow-y-auto custom-scrollbar">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {particles.map((p) => (
            <motion.div
              key={p.id}
              animate={{ 
                y: [`${p.y}%`, `${p.y - 15}%`],
                opacity: [0, 0.4, 0]
              }}
              transition={{
                duration: 5 + Math.random() * 3,
                repeat: Infinity,
                ease: "easeInOut"
              }}
              className="absolute bg-blue-400 rounded-full"
              style={{
                left: `${p.x}%`,
                width: `${p.size}px`,
                height: `${p.size}px`,
              }}
            />
          ))}
        </div>

        <div className="relative mb-8 flex items-center justify-center">
          <div className="absolute w-24 h-24 bg-blue-500/10 rounded-full blur-xl animate-pulse" />
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 5, repeat: Infinity, ease: "linear" }}
            className="absolute w-20 h-20 rounded-full border border-dashed border-blue-400/40"
          />
          <motion.div
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            className="relative w-14 h-14 rounded-full bg-slate-900/90 border border-slate-800 flex items-center justify-center"
          >
            <Timer className="w-7 h-7 text-blue-400 animate-pulse" />
          </motion.div>
        </div>

        <div className="h-6 mb-4 flex items-center justify-center z-10">
          <AnimatePresence mode="wait">
            <motion.h3
              key={loadingStepIdx}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.25 }}
              className="text-lg font-bold text-slate-200 tracking-wide font-mono"
            >
              {LOADING_STEPS[loadingStepIdx]}
            </motion.h3>
          </AnimatePresence>
        </div>

        <p className="text-xs text-slate-400 max-w-xs text-center mb-8 z-10 leading-relaxed">
          Calibrating grading metrics, timers, and randomized academic selections...
        </p>

        <div className="relative w-20 h-20 flex items-center justify-center z-10">
          <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90 overflow-visible">
            <circle
              cx="40"
              cy="40"
              r="34"
              className="stroke-slate-800/60 fill-none"
              strokeWidth="4"
            />
            <motion.circle
              cx="40"
              cy="40"
              r="34"
              className="stroke-blue-500 fill-none"
              strokeWidth="4"
              strokeDasharray="213.52"
              strokeDashoffset={213.52 - (213.52 * loadingProgress) / 100}
              transition={{ ease: "linear" }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <span className="text-sm font-bold text-slate-300 font-mono">{Math.round(loadingProgress)}%</span>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER: RESULTS COMPLETED OVERLAY / MODAL
  // ==========================================
  const renderResultModal = () => {
    const percentage = Math.round((score / Math.max(1, questions.length)) * 100);
    let message = "Good effort!";
    let BadgeIcon = Award;
    let badgeColor = "from-indigo-400 to-indigo-600 shadow-indigo-500/20";
    let badgeText = "Scholar Explorer";

    if (percentage >= 90) {
      message = "Academic Genius! Perfect score!";
      BadgeIcon = Star;
      badgeColor = "from-amber-400 to-amber-600 shadow-amber-500/20";
      badgeText = "Summa Cum Laude";
    } else if (percentage >= 80) {
      message = "Excellent work! High honors!";
      BadgeIcon = Trophy;
      badgeColor = "from-blue-400 to-blue-600 shadow-blue-500/20";
      badgeText = "Honor Roll Student";
    } else if (percentage >= 50) {
      message = "Keep practicing, you are getting there!";
      BadgeIcon = CheckCircle;
      badgeColor = "from-emerald-400 to-emerald-600 shadow-emerald-500/20";
      badgeText = "Knowledge Achiever";
    } else {
      BadgeIcon = ShieldAlert;
      badgeColor = "from-slate-400 to-slate-600 shadow-slate-500/20";
      badgeText = "Determination Badge";
    }

    return (
      <AnimatePresence>
        {showResultModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.94, y: 30, filter: "blur(4px)" }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.94, y: 30, filter: "blur(4px)" }}
              transition={{ type: "spring", damping: 20, stiffness: 120 }}
              className="bg-white dark:bg-slate-900 rounded-[24px] sm:rounded-[28px] shadow-2xl overflow-y-auto max-h-[90vh] custom-scrollbar max-w-lg w-full relative border border-slate-100 dark:border-slate-800"
            >
              <button 
                onClick={() => setShowResultModal(false)}
                className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 p-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-full transition-colors z-20 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="p-5 sm:p-8 text-center">
                <div className="relative w-36 h-36 mx-auto mb-6 flex items-center justify-center">
                  <svg viewBox="0 0 144 144" className="absolute inset-0 w-full h-full -rotate-90 overflow-visible">
                    <circle
                      cx="72"
                      cy="72"
                      r="64"
                      className="stroke-slate-100 dark:stroke-slate-800 fill-none"
                      strokeWidth="6"
                    />
                    <motion.circle
                      cx="72"
                      cy="72"
                      r="64"
                      className="stroke-primary-500 fill-none"
                      strokeWidth="6"
                      strokeLinecap="round"
                      initial={{ strokeDashoffset: 402.12 }}
                      animate={{ strokeDashoffset: 402.12 - (402.12 * ringProgress) / 100 }}
                      transition={{ duration: 1.5, ease: "easeOut" }}
                      strokeDasharray="402.12"
                    />
                  </svg>

                  <motion.div
                    initial={{ scale: 0, rotate: -45 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", delay: 0.4, stiffness: 180, damping: 15 }}
                    className={`relative w-24 h-24 bg-gradient-to-br ${badgeColor} rounded-full flex items-center justify-center shadow-lg z-10 text-white`}
                  >
                    <BadgeIcon className="w-11 h-11" />
                    
                    <motion.div 
                      animate={{ scale: [1, 1.2, 1] }} 
                      transition={{ duration: 1.5, repeat: Infinity }}
                      className="absolute -top-1 -right-1 bg-amber-400 text-slate-950 p-1 rounded-full border-2 border-white dark:border-slate-900"
                    >
                      <Sparkles className="w-3 h-3 fill-current" />
                    </motion.div>
                  </motion.div>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary-50 dark:bg-slate-800 text-primary-600 dark:text-primary-400 rounded-full text-xs font-black uppercase tracking-wider mb-3 border border-primary-100 dark:border-slate-700 shadow-sm"
                >
                  <Award className="w-3.5 h-3.5" />
                  {badgeText}
                </motion.div>

                <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">
                  Quiz Completed!
                </h2>
                <p className="text-slate-500 dark:text-slate-400 mb-6 font-medium italic text-sm">&quot;{message}&quot;</p>
                
                <motion.div 
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                  className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-5 mb-5 border border-slate-100 dark:border-slate-800"
                >
                  <div className="text-5xl font-black text-primary-600 dark:text-primary-400 mb-0.5 tracking-tighter font-mono tabular-nums">
                    {countedScore}<span className="text-2xl text-slate-300 dark:text-slate-600 font-normal">/{questions.length}</span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    <span>Correct: {countedScore}</span>
                    <span>•</span>
                    <span>Accuracy: {percentage}%</span>
                    {elapsedSeconds > 0 && (
                      <>
                        <span>•</span>
                        <span>
                          Time: {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, '0')}
                        </span>
                      </>
                    )}
                  </div>

                  {rewardResult && (rewardResult.xpAwarded > 0 || rewardResult.coinsAwarded > 0) && (
                    <div className="mt-3.5 pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-center gap-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold font-mono tabular-nums">
                        <TrendingUp className="w-3.5 h-3.5" />+{rewardResult.xpAwarded} XP
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-xs font-extrabold font-mono tabular-nums">
                        <Coins className="w-3.5 h-3.5" />+{rewardResult.coinsAwarded} Coins
                      </span>
                      {rewardResult.unlockedAchievements?.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                          <Trophy className="w-3.5 h-3.5" />
                          {rewardResult.unlockedAchievements[0].title}
                        </span>
                      )}
                    </div>
                  )}

                  {incompleteQuizNotice && (
                    <div className="mt-3.5 pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>{incompleteQuizNotice}</span>
                    </div>
                  )}
                </motion.div>

                <button
                  type="button"
                  onClick={() => setShowResultModal(false)}
                  className="mb-4 w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs transition-colors cursor-pointer"
                >
                  Review All Answers &amp; Explanations
                </button>

                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      onClick={handleSaveClick}
                      disabled={localSaved}
                      className={`p-3 border rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-xs transition cursor-pointer ${
                        localSaved
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-600 dark:text-emerald-400 cursor-not-allowed shadow-none'
                          : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:scale-[1.02]'
                      }`}
                    >
                      <Check className={`w-4 h-4 ${localSaved ? 'text-emerald-500' : 'text-slate-400'}`} />
                      <span>{localSaved ? "Saved" : "Save Score"}</span>
                    </button>

                    <button
                      onClick={() => setIsExportOpen(true)}
                      className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-sm transition hover:scale-[1.02]"
                    >
                      <Download className="w-4 h-4 text-amber-500" />
                      <span>Export Quiz</span>
                    </button>

                    <button
                      onClick={async () => {
                        try {
                          let quizText = "🧠 SJ Tutor AI Quiz Challenge 🧠\n\n";
                          questions.forEach((q, i) => {
                            quizText += `Q${i+1}: ${q.question}\n`;
                            q.options.forEach((opt, j) => {
                              quizText += `   ${String.fromCharCode(65+j)}) ${opt}\n`;
                            });
                            quizText += `\n`;
                          });
                          await navigator.clipboard.writeText(quizText);
                          triggerToast("Quiz Copied! 📋", "Full quiz questions copied to clipboard.", "Quiz Updates");
                        } catch {
                          triggerToast("Copy Failed", "Could not copy quiz content to clipboard.", "Important Alerts");
                        }
                      }}
                      className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-xs transition hover:scale-[1.02]"
                    >
                      <Copy className="w-4 h-4 text-slate-500" />
                      <span>Copy Quiz</span>
                    </button>

                    <button
                      onClick={handleSharePublicLinkClick}
                      disabled={isSharingPublic}
                      className="p-3 bg-gradient-to-r from-primary-500 to-primary-700 text-white rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-sm transition hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed min-w-[80px]"
                    >
                      {isSharingPublic ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      ) : (
                        <Share2 className="w-4 h-4" />
                      )}
                      <span>{isSharingPublic ? "Sharing..." : "Share Link"}</span>
                    </button>
                  </div>

                  <button
                    onClick={onReset}
                    className="flex items-center justify-center px-8 py-3.5 bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white rounded-xl font-bold transition-all hover:scale-[1.01] active:scale-95 w-full shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Retake Another Quiz
                  </button>

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                    <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Quick Share Score</p>
                    <div className="flex justify-center gap-3">
                      {['whatsapp', 'facebook', 'telegram', 'copy'].map(plat => (
                        <button 
                          key={plat}
                          onClick={() => handleShare(plat)} 
                          className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full hover:bg-primary-50 dark:hover:bg-primary-900/30 hover:text-primary-600 transition-all hover:scale-110"
                        >
                          {plat === 'whatsapp' && <MessageCircle className="w-5 h-5" />}
                          {plat === 'facebook' && <Facebook className="w-5 h-5" />}
                          {plat === 'telegram' && <Send className="w-5 h-5" />}
                          {plat === 'copy' && <Link className="w-5 h-5" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  };

  return (
    <div className="flex flex-col min-h-full space-y-6 animate-in fade-in duration-300">
      {renderResultModal()}

      {isViewingShared && onAddToMyList && (
        <div className="bg-primary-50 dark:bg-slate-800 border border-primary-100 dark:border-slate-700 px-6 py-4 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-4 animate-in fade-in duration-300">
          <div className="flex items-center gap-3">
            <span role="img" aria-label="gift" className="text-xl">✨</span>
            <div className="text-left">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Viewing Shared Quiz</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">This AI-generated interactive quiz was shared with you. Save it to practice later!</p>
            </div>
          </div>
          <button
            onClick={onAddToMyList}
            disabled={isAddedToList}
            className={`w-full sm:w-auto px-5 py-2.5 text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 ${
              isAddedToList 
                ? 'bg-slate-200 text-slate-450 dark:bg-slate-700 dark:text-slate-400 cursor-not-allowed shadow-none' 
                : 'bg-primary-600 hover:bg-primary-700 text-white transform hover:-translate-y-0.5'
            }`}
          >
            {isAddedToList ? '✓ Added to Study History' : '📥 Add to My Study List'}
          </button>
        </div>
      )}
      
      {quizCompleted && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-slate-200 dark:border-slate-800 overflow-hidden animate-in slide-in-from-bottom-4 duration-500 flex flex-col min-h-[500px]">
          <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 shrink-0">
            <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-base sm:text-lg">
              <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>Review Answers & Explanations</span>
            </h3>
            <button 
              onClick={() => setShowResultModal(true)}
              className="text-primary-600 font-bold text-xs sm:text-sm hover:underline cursor-pointer shrink-0"
            >
              View Final Score Card
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[70vh] custom-scrollbar">
            {questions.map((q, idx) => {
              const userAnswer = userAnswers[idx];
              const isCorrect = userAnswer === q.correctAnswerIndex;
              const isSkipped = userAnswer === null;

              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: Math.min(idx * 0.06, 0.5) }}
                  className="p-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <p className="font-semibold text-slate-800 dark:text-slate-200 flex gap-3 text-left">
                      <span className="text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-sm shrink-0 h-fit">{idx + 1}</span>
                      <span>{q.question}</span>
                    </p>
                    
                    <div>
                      {isSkipped ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 rounded-full text-xs font-black">
                          Skipped
                        </span>
                      ) : isCorrect ? (
                        <motion.span
                          initial={{ scale: 0.85 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 rounded-full text-xs font-black"
                        >
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                          Correct
                        </motion.span>
                      ) : (
                        <motion.span
                          initial={{ x: -4 }}
                          animate={{ x: [0, -4, 4, -2, 2, 0] }}
                          transition={{ duration: 0.4 }}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 text-rose-750 dark:text-rose-400 rounded-full text-xs font-black"
                        >
                          <XCircle className="w-3.5 h-3.5 text-rose-500" />
                          Incorrect
                        </motion.span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pl-0 sm:pl-8 mb-4">
                    {q.options.map((opt, optIdx) => {
                      let optionStyle = "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400";
                      let indicatorIcon = null;

                      if (optIdx === q.correctAnswerIndex) {
                        optionStyle = "bg-emerald-50/70 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold";
                        indicatorIcon = <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />;
                      } else if (optIdx === userAnswer) {
                        optionStyle = "bg-rose-50/70 dark:bg-rose-950/10 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-350 font-bold";
                        indicatorIcon = <XCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />;
                      }

                      return (
                        <div 
                          key={optIdx} 
                          className={`px-4 py-3 rounded-xl border text-sm flex justify-between items-center transition-all ${optionStyle}`}
                        >
                          <span>{opt}</span>
                          {indicatorIcon}
                        </div>
                      );
                    })}
                  </div>
                  <div className="ml-0 sm:ml-8 p-4 bg-slate-50 dark:bg-slate-800/30 rounded-xl text-sm text-slate-600 dark:text-slate-400 border border-slate-100 dark:border-slate-800 italic text-left">
                    <span className="font-bold text-slate-700 dark:text-slate-300 not-italic">Quick Tip: </span>
                    {q.explanation}
                  </div>
                </motion.div>
              );
            })}
          </div>
          <div className="p-6 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 text-center shrink-0">
            <button
              onClick={onReset}
              className="px-8 py-3 bg-primary-600 text-white rounded-xl font-bold shadow-lg shadow-primary-600/20 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              Ready for another challenge?
            </button>
          </div>
        </div>
      )}

      {/* Main Active Quiz Screen */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden relative flex-col ${quizCompleted ? 'hidden' : 'flex'}`}>
        {/* Smooth Animated Progress Bar */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 shrink-0 overflow-hidden">
          <motion.div 
            className="bg-gradient-to-r from-blue-600 via-primary-600 to-violet-600 h-1.5"
            animate={{ width: `${((currentIndex + 1) / Math.max(1, questions.length)) * 100}%` }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        <div className="p-4 sm:p-6 flex-1">
          {/* Compact Gamification & Session Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2.5 py-1 rounded-lg border border-primary-100 dark:border-primary-900/40 font-mono tabular-nums">
                Q {currentIndex + 1}/{questions.length}
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                Lv.{levelInfo.level} • {(gamificationProfile?.totalXP || 0).toLocaleString()} XP
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500 dark:text-slate-400 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                <Timer className="w-3.5 h-3.5" />
                {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, '0')}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Click or press A–{String.fromCharCode(64 + Math.max(1, currentQuestion?.options?.length || 4))}
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg text-[11px]">
                Answered {userAnswers.filter((a) => a !== null).length}/{questions.length}
              </span>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentIndex}
              initial={{ opacity: 0, x: slideDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: slideDirection * -24 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              <h3 className="text-base sm:text-xl font-semibold text-slate-800 dark:text-white mb-5 text-left leading-relaxed">
                {currentQuestion?.question}
              </h3>

              <div className="space-y-2.5 sm:space-y-3">
                {currentQuestion?.options.map((option, idx) => {
                  const selectedIdx = userAnswers[currentIndex];
                  const isSelected = selectedIdx === idx;
                  const optionLetter = String.fromCharCode(65 + idx);

                  const optionClass = isSelected
                    ? "border-primary-500 bg-primary-50 dark:bg-primary-950/25 ring-1 ring-primary-500 text-primary-700 dark:text-primary-300 font-semibold shadow-sm"
                    : "border-slate-200 dark:border-slate-800 hover:border-primary-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300";

                  return (
                    <motion.button
                      key={`${currentIndex}-opt-${idx}`}
                      type="button"
                      aria-keyshortcuts={optionLetter}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => handleOptionSelect(idx)}
                      className={`w-full min-h-[52px] text-left p-3.5 sm:p-4 rounded-xl border-2 transition-colors flex justify-between items-center gap-3 cursor-pointer ${optionClass}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-primary-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {optionLetter}
                        </span>
                        <span className="font-medium text-sm sm:text-base break-words">{option}</span>
                      </div>
                      {isSelected && (
                        <CheckCircle className="w-5 h-5 text-primary-500 shrink-0" />
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>

        </div>

        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50/70 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 shrink-0">
          {/* Back Button */}
          {currentIndex > 0 ? (
            <motion.button
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.96 }}
              onClick={handlePrevious}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Previous
            </motion.button>
          ) : (
            <div />
          )}

          {/* Next, Skip, or Final Results Button */}
          <div className="flex items-center gap-3 ml-auto">
            {currentIndex === questions.length - 1 ? (
              <motion.button
                whileHover={{ scale: 1.03, x: 2 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleNext}
                className="inline-flex items-center justify-center min-h-[44px] px-5 sm:px-6 py-2.5 bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-500 hover:to-indigo-500 text-white rounded-xl font-bold text-xs transition shadow-md shadow-primary-500/20 cursor-pointer"
              >
                Finish &amp; View Results
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </motion.button>
            ) : userAnswers[currentIndex] === null ? (
              <motion.button
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleNext}
                className="inline-flex items-center justify-center min-h-[44px] px-4 sm:px-5 py-2.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 rounded-xl font-bold text-xs transition cursor-pointer"
              >
                Skip Question
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.03, x: 2 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleNext}
                className="inline-flex items-center justify-center min-h-[44px] px-5 sm:px-6 py-2.5 bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-500 hover:to-indigo-500 text-white rounded-xl font-bold text-xs transition shadow-md shadow-primary-500/20 cursor-pointer"
              >
                Next Question
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </motion.button>
            )}
          </div>
        </div>
      </div>
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        contentType="quiz"
        contentData={questions}
        title="Interactive Quiz"
        metadata={{
          score: `${score}/${questions.length}`
        }}
      />
    </div>
  );
};

export default QuizView;
