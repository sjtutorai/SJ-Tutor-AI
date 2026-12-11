/**
 * Centralized Gamification Configuration & Pure Deterministic Calculators
 * Shared safely between Frontend UI and Express Backend Engine.
 */

export type GamificationActivityType =
  | 'tutor_session'
  | 'quiz_complete'
  | 'chapter_complete'
  | 'revision_session'
  | 'daily_mission'
  | 'weekly_challenge'
  | 'practice_milestone'
  | 'study_goal';

export type StudentClassNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type ClassLearningModeId =
  | 'FOUNDATION'
  | 'EXPLORER'
  | 'SCHOLAR'
  | 'CHAMPION'
  | 'SENIOR_MASTERY';

export type BadgeRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface RewardRuleConfig {
  tutorSessionXp: number;
  tutorSessionCoins: number;
  quizCompleteXp: number;
  quizCompleteCoins: number;
  quizAccuracy80BonusXp: number;
  quizAccuracy80BonusCoins: number;
  quizAccuracy100BonusXp: number;
  quizAccuracy100BonusCoins: number;
  chapterCompleteXp: number;
  chapterCompleteCoins: number;
  revisionSessionXp: number;
  revisionSessionCoins: number;
  dailyMissionXp: number;
  dailyMissionCoins: number;
  weeklyChallengeXp: number;
  weeklyChallengeCoins: number;
  practiceMilestoneXp: number;
  practiceMilestoneCoins: number;
  studyGoalXp: number;
  studyGoalCoins: number;
}

export const DEFAULT_REWARD_CONFIG: RewardRuleConfig = {
  tutorSessionXp: 20,
  tutorSessionCoins: 5,
  quizCompleteXp: 15,
  quizCompleteCoins: 5,
  quizAccuracy80BonusXp: 15,
  quizAccuracy80BonusCoins: 5,
  quizAccuracy100BonusXp: 25,
  quizAccuracy100BonusCoins: 10,
  chapterCompleteXp: 50,
  chapterCompleteCoins: 15,
  revisionSessionXp: 20,
  revisionSessionCoins: 5,
  dailyMissionXp: 30,
  dailyMissionCoins: 10,
  weeklyChallengeXp: 100,
  weeklyChallengeCoins: 30,
  practiceMilestoneXp: 20,
  practiceMilestoneCoins: 5,
  studyGoalXp: 20,
  studyGoalCoins: 5,
};

export interface RankTierDefinition {
  name: string;
  minLevel: number;
  maxLevel: number;
  accentHex: string;
  badgeClass: string;
  description: string;
}

export const RANK_TIERS: RankTierDefinition[] = [
  {
    name: 'Beginner',
    minLevel: 1,
    maxLevel: 5,
    accentHex: '#64748B',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    description: 'Building consistent daily study habits',
  },
  {
    name: 'Explorer',
    minLevel: 6,
    maxLevel: 10,
    accentHex: '#0284C7',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
    description: 'Discovering core concepts across subjects',
  },
  {
    name: 'Scholar',
    minLevel: 11,
    maxLevel: 20,
    accentHex: '#2563EB',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    description: 'Applying concepts with strong accuracy',
  },
  {
    name: 'Expert',
    minLevel: 21,
    maxLevel: 30,
    accentHex: '#7C3AED',
    badgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300',
    description: 'Mastering multi-step analytical challenges',
  },
  {
    name: 'Master',
    minLevel: 31,
    maxLevel: 40,
    accentHex: '#9333EA',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300',
    description: 'Consistent excellence across chapters and revisions',
  },
  {
    name: 'Genius',
    minLevel: 41,
    maxLevel: 50,
    accentHex: '#059669',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    description: 'Deep conceptual clarity and exam readiness',
  },
  {
    name: 'Grandmaster',
    minLevel: 51,
    maxLevel: 75,
    accentHex: '#D97706',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    description: 'Top-tier dedication and full-syllabus mastery',
  },
  {
    name: 'Legend',
    minLevel: 76,
    maxLevel: 100,
    accentHex: '#EAB308',
    badgeClass: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900/50 dark:text-yellow-300',
    description: 'Pinnacle of academic discipline on SJ Tutor AI',
  },
];

export const MAX_LEVEL = 100;

/**
 * Total cumulative XP required to reach a given level (1..100).
 * Level 1 = 0 XP. Increasing curve: step(L) = 90 + (L - 1) * 25 + Math.floor((L - 1) ** 1.35 * 4).
 */
export function getTotalXpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  if (clamped === 1) return 0;
  let total = 0;
  for (let l = 1; l < clamped; l++) {
    total += 90 + (l - 1) * 22 + Math.floor(Math.pow(l - 1, 1.3) * 3);
  }
  return total;
}

export interface LevelProgressInfo {
  level: number;
  rank: string;
  rankTier: RankTierDefinition;
  totalXP: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressPercent: number;
  isMaxLevel: boolean;
}

export function calculateLevelProgress(totalXP: number): LevelProgressInfo {
  const safeXp = Math.max(0, Math.floor(Number(totalXP) || 0));
  let level = 1;
  for (let l = 2; l <= MAX_LEVEL; l++) {
    if (safeXp >= getTotalXpForLevel(l)) {
      level = l;
    } else {
      break;
    }
  }
  const rankTier =
    RANK_TIERS.find((r) => level >= r.minLevel && level <= r.maxLevel) || RANK_TIERS[0];
  const currentLevelFloorXp = getTotalXpForLevel(level);
  const isMaxLevel = level >= MAX_LEVEL;
  const nextLevelXp = isMaxLevel ? currentLevelFloorXp : getTotalXpForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelFloorXp);
  const xpIntoLevel = isMaxLevel ? span : Math.max(0, safeXp - currentLevelFloorXp);
  const xpNeededForNext = isMaxLevel ? 0 : Math.max(0, nextLevelXp - safeXp);
  const progressPercent = isMaxLevel ? 100 : Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100)));

  return {
    level,
    rank: rankTier.name,
    rankTier,
    totalXP: safeXp,
    currentLevelFloorXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeededForNext,
    progressPercent,
    isMaxLevel,
  };
}

/**
 * Extracts a numeric class (1–12) from any student profile grade string
 * (e.g. "10th Grade", "Class 9", "8", "Grade 5", "1st PUC", "Class 12 Science").
 */
export function parseStudentClassNumber(grade?: string | null): StudentClassNumber {
  const raw = String(grade || '').trim().toLowerCase();
  if (!raw) return 10;

  if (raw.includes('2nd puc') || raw.includes('puc 2') || raw.includes('puc ii')) return 12;
  if (raw.includes('1st puc') || raw.includes('puc 1') || raw.includes('puc i')) return 11;

  const numMatch = raw.match(/(?:^|[^0-9])(12|11|10|[1-9])(?:st|nd|rd|th)?(?=$|[^0-9])/);
  if (numMatch) {
    return Number(numMatch[1]) as StudentClassNumber;
  }

  if (raw.includes('twelfth')) return 12;
  if (raw.includes('eleventh')) return 11;
  if (raw.includes('tenth')) return 10;
  if (raw.includes('ninth')) return 9;
  if (raw.includes('eighth')) return 8;
  if (raw.includes('seventh')) return 7;
  if (raw.includes('sixth')) return 6;
  if (raw.includes('fifth')) return 5;
  if (raw.includes('fourth')) return 4;
  if (raw.includes('third')) return 3;
  if (raw.includes('second')) return 2;
  if (raw.includes('first')) return 1;
  return 10;
}

export interface ClassAdaptiveProfile {
  classNumber: StudentClassNumber;
  modeId: ClassLearningModeId;
  modeName: string;
  tagline: string;
  focusAreas: string[];
  recommendedSubjects: string[];
  quizPromptDirectives: string;
  examMarksSeparated: boolean;
  adaptiveChallenges: {
    id: string;
    title: string;
    subject: string;
    chapter: string;
    mode: 'QUIZ' | 'TUTOR' | 'SUMMARY' | 'HOMEWORK';
    difficulty: 'Easy' | 'Medium' | 'Hard';
    questionCount: number;
    challengeType: string;
    description: string;
  }[];
}

export function getClassAdaptiveProfile(grade?: string | null, board = 'CBSE'): ClassAdaptiveProfile {
  const classNumber = parseStudentClassNumber(grade);
  const safeBoard = (board || 'CBSE').trim();

  if (classNumber === 8) {
    return {
      classNumber: 8,
      modeId: 'EXPLORER',
      modeName: 'Explorer Mode',
      tagline: 'Fundamentals, curiosity & interactive discovery',
      focusAreas: [
        'Maths puzzle challenges',
        'Science discovery activities',
        'English vocabulary & grammar challenges',
        'Geography & History knowledge quests',
        'Interactive chapter quizzes',
      ],
      recommendedSubjects: ['Mathematics', 'Science', 'English', 'Social Science', 'Geography', 'History'],
      quizPromptDirectives: `Class 8 (${safeBoard}) Explorer Mode: emphasize crystal-clear fundamentals, real-life curiosity puzzles, vocabulary/grammar reasoning, and memorable conceptual discoveries.`,
      examMarksSeparated: false,
      adaptiveChallenges: [
        {
          id: 'c8-math-puzzle',
          title: 'Maths Puzzle Challenge',
          subject: 'Mathematics',
          chapter: 'Linear Equations in One Variable',
          mode: 'QUIZ',
          difficulty: 'Medium',
          questionCount: 10,
          challengeType: 'Puzzle Quiz',
          description: 'Solve 10 logic-rich equation & number puzzles tailored for Class 8.',
        },
        {
          id: 'c8-science-discovery',
          title: 'Science Discovery Quiz',
          subject: 'Science',
          chapter: 'Force and Pressure',
          mode: 'QUIZ',
          difficulty: 'Medium',
          questionCount: 8,
          challengeType: 'Discovery Lab',
          description: 'Explore everyday physics phenomena and test conceptual curiosity.',
        },
        {
          id: 'c8-english-vocab',
          title: 'Vocabulary & Grammar Sprint',
          subject: 'English',
          chapter: 'Active and Passive Voice & Idioms',
          mode: 'QUIZ',
          difficulty: 'Easy',
          questionCount: 8,
          challengeType: 'Language Quest',
          description: 'Strengthen grammar rules and contextual vocabulary mastery.',
        },
        {
          id: 'c8-history-geo',
          title: 'Geography & History Explorer',
          subject: 'Social Science',
          chapter: 'Resources and Modern Indian History',
          mode: 'SUMMARY',
          difficulty: 'Medium',
          questionCount: 5,
          challengeType: 'Concept Explorer',
          description: 'Structured memory notes & flashcards for fast chapter recall.',
        },
      ],
    };
  }

  if (classNumber === 9) {
    return {
      classNumber: 9,
      modeId: 'SCHOLAR',
      modeName: 'Scholar Mode',
      tagline: 'Conceptual understanding & application-based mastery',
      focusAreas: [
        'Algebra & Coordinate Geometry challenges',
        'Physics reasoning & motion numericals',
        'Chemistry concept quizzes',
        'Biology diagram & tissue identification',
        'Assertion-Reason & application questions',
      ],
      recommendedSubjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Science', 'English', 'Social Science'],
      quizPromptDirectives: `Class 9 (${safeBoard}) Scholar Mode: include application-based problems, Assertion-Reason style reasoning, conceptual numericals, and diagram-based identification strictly aligned with Class 9 syllabus.`,
      examMarksSeparated: false,
      adaptiveChallenges: [
        {
          id: 'c9-algebra-mastery',
          title: 'Algebra & Polynomials Mastery',
          subject: 'Mathematics',
          chapter: 'Polynomials and Linear Equations',
          mode: 'QUIZ',
          difficulty: 'Medium',
          questionCount: 10,
          challengeType: 'Application Test',
          description: 'Tackle factorization, identities, and application-based algebra problems.',
        },
        {
          id: 'c9-physics-reasoning',
          title: 'Physics Reasoning & Assertion',
          subject: 'Physics',
          chapter: 'Laws of Motion and Gravitation',
          mode: 'QUIZ',
          difficulty: 'Hard',
          questionCount: 8,
          challengeType: 'Assertion-Reason',
          description: 'Master Newton’s laws with conceptual and Assertion-Reason challenges.',
        },
        {
          id: 'c9-chemistry-concepts',
          title: 'Chemistry Atomic Concepts',
          subject: 'Chemistry',
          chapter: 'Atoms and Molecules',
          mode: 'QUIZ',
          difficulty: 'Medium',
          questionCount: 8,
          challengeType: 'Concept Quiz',
          description: 'Verify chemical laws, valency, and mole fundamentals.',
        },
        {
          id: 'c9-biology-revision',
          title: 'Biology Cell & Tissue Recall',
          subject: 'Biology',
          chapter: 'The Fundamental Unit of Life',
          mode: 'SUMMARY',
          difficulty: 'Medium',
          questionCount: 5,
          challengeType: 'Diagram & Recall',
          description: 'Build revision flashcards covering organelles and cellular functions.',
        },
      ],
    };
  }

  if (classNumber === 10) {
    return {
      classNumber: 10,
      modeId: 'CHAMPION',
      modeName: 'Champion Mode',
      tagline: 'Board examination readiness & structured revision',
      focusAreas: [
        'Board-style & PYQ pattern quizzes',
        'Timed examination mock practice',
        'Chapter completion & weak-topic drill',
        'Subject-wise full-syllabus revision',
        'Exam marks tracked separately from XP',
      ],
      recommendedSubjects: ['Mathematics', 'Science', 'Social Science', 'English', 'Computer Science'],
      quizPromptDirectives: `Class 10 (${safeBoard}) Champion Mode: mirror official board examination patterns, previous-year question (PYQ) rigor, case-study/competency MCQs, and high-yield scoring concepts strictly for Class 10 ${safeBoard}.`,
      examMarksSeparated: true,
      adaptiveChallenges: [
        {
          id: 'c10-board-science',
          title: 'Board-Style Science Mock',
          subject: 'Science',
          chapter: 'Light Reflection and Refraction',
          mode: 'QUIZ',
          difficulty: 'Hard',
          questionCount: 10,
          challengeType: 'Timed Board Drill',
          description: 'Previous-year style competency MCQs; exam score stays separate from XP.',
        },
        {
          id: 'c10-pyq-maths',
          title: 'PYQ Mathematics Practice',
          subject: 'Mathematics',
          chapter: 'Quadratic Equations and Trigonometry',
          mode: 'QUIZ',
          difficulty: 'Hard',
          questionCount: 10,
          challengeType: 'PYQ Practice',
          description: 'High-weightage Class 10 board questions with step-by-step solutions.',
        },
        {
          id: 'c10-sst-revision',
          title: 'Board Revision Capsule',
          subject: 'Social Science',
          chapter: 'Nationalism in India',
          mode: 'SUMMARY',
          difficulty: 'Hard',
          questionCount: 5,
          challengeType: 'Chapter Revision',
          description: 'Dates, events, and exam-ready points with instant recall flashcards.',
        },
        {
          id: 'c10-weak-topic-tutor',
          title: 'Weak-Topic Concept Drill',
          subject: 'Science',
          chapter: 'Carbon and its Compounds',
          mode: 'TUTOR',
          difficulty: 'Medium',
          questionCount: 5,
          challengeType: 'Guided Tutor Check',
          description: 'Resolve tough board doubts with follow-up knowledge checks.',
        },
      ],
    };
  }

  if (classNumber <= 7) {
    const mathChapter =
      classNumber <= 3
        ? 'Addition, Subtraction and Number Patterns'
        : classNumber <= 5
        ? 'Multiplication, Division and Fractions'
        : classNumber === 6
        ? 'Fractions and Decimals'
        : 'Integers and Simple Equations';
    const scienceChapter =
      classNumber <= 5
        ? 'Plants, Animals and Our Environment'
        : classNumber === 6
        ? 'Components of Food and Light'
        : 'Nutrition in Plants and Heat';
    return {
      classNumber,
      modeId: 'FOUNDATION',
      modeName: 'Foundation Mode',
      tagline: `Class ${classNumber} core fundamentals & joyful discovery`,
      focusAreas: [
        'Number sense & visual maths',
        'Everyday science observations',
        'Grammar & reading comprehension',
        'Short confidence-building quizzes',
      ],
      recommendedSubjects: ['Mathematics', 'Science', 'English', 'Social Science'],
      quizPromptDirectives: `Class ${classNumber} (${safeBoard}) Foundation Mode: friendly, clear language, strong fundamentals, encouraging explanations strictly matching Class ${classNumber} syllabus.`,
      examMarksSeparated: false,
      adaptiveChallenges: [
        {
          id: `c${classNumber}-math-core`,
          title: `Class ${classNumber} Maths Foundations`,
          subject: 'Mathematics',
          chapter: mathChapter,
          mode: 'QUIZ',
          difficulty: 'Easy',
          questionCount: 6,
          challengeType: 'Core Practice',
          description: `Step-by-step Class ${classNumber} conceptual questions to strengthen fundamentals.`,
        },
        {
          id: `c${classNumber}-science-core`,
          title: `Class ${classNumber} Science Explorer`,
          subject: 'Science',
          chapter: scienceChapter,
          mode: 'QUIZ',
          difficulty: 'Easy',
          questionCount: 6,
          challengeType: 'Concept Quiz',
          description: `Engaging Class ${classNumber} questions based on real-life science observations.`,
        },
        {
          id: `c${classNumber}-english-core`,
          title: `Class ${classNumber} English & Grammar`,
          subject: 'English',
          chapter: 'Grammar, Reading and Vocabulary',
          mode: 'QUIZ',
          difficulty: 'Easy',
          questionCount: 6,
          challengeType: 'Language Builder',
          description: `Fun vocabulary, comprehension, and grammar drills for Class ${classNumber}.`,
        },
        {
          id: `c${classNumber}-revision-core`,
          title: `Class ${classNumber} Quick Chapter Notes`,
          subject: 'Social Science',
          chapter: 'Our World and Key Concepts',
          mode: 'SUMMARY',
          difficulty: 'Easy',
          questionCount: 5,
          challengeType: 'Summary Revision',
          description: `Easy-to-remember Class ${classNumber} summary notes for rapid revision.`,
        },
      ],
    };
  }

  // Class 11 & 12
  return {
    classNumber,
    modeId: 'SENIOR_MASTERY',
    modeName: 'Senior Mastery Mode',
    tagline: `Class ${classNumber} analytical depth & board/entrance prep`,
    focusAreas: [
      'Deep conceptual & numerical drills',
      'Board & entrance-aligned question sets',
      'Formula & derivation revision sheets',
      'Structured weak-topic mastery',
    ],
    recommendedSubjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'English'],
    quizPromptDirectives: `Class ${classNumber} (${safeBoard}) Senior Mastery Mode: rigorous conceptual analysis, multi-step numericals, and board/competitive examination quality strictly aligned with Class ${classNumber} ${safeBoard}.`,
    examMarksSeparated: classNumber === 12,
    adaptiveChallenges: [
      {
        id: `c${classNumber}-physics-drill`,
        title: `Class ${classNumber} Physics Drill`,
        subject: 'Physics',
        chapter: classNumber === 11 ? 'Kinematics and Laws of Motion' : 'Electrostatics and Current Electricity',
        mode: 'QUIZ',
        difficulty: 'Hard',
        questionCount: 10,
        challengeType: 'Analytical Quiz',
        description: `High-rigor Class ${classNumber} conceptual & numerical questions for mastery.`,
      },
      {
        id: `c${classNumber}-math-drill`,
        title: `Class ${classNumber} Calculus & Algebra`,
        subject: 'Mathematics',
        chapter: classNumber === 11 ? 'Limits, Derivatives and Trigonometry' : 'Continuity, Differentiability and Integrals',
        mode: 'QUIZ',
        difficulty: 'Hard',
        questionCount: 10,
        challengeType: 'Mastery Check',
        description: `Structured Class ${classNumber} problem-solving drills aligned to board standards.`,
      },
      {
        id: `c${classNumber}-chemistry-drill`,
        title: `Class ${classNumber} Chemistry Mastery`,
        subject: 'Chemistry',
        chapter: classNumber === 11 ? 'Chemical Bonding and Thermodynamics' : 'Electrochemistry and Organic Mechanisms',
        mode: 'QUIZ',
        difficulty: 'Medium',
        questionCount: 8,
        challengeType: 'Concept & Reaction Drill',
        description: `Key equations, reactions, and numericals for Class ${classNumber} Chemistry.`,
      },
      {
        id: `c${classNumber}-tutor-drill`,
        title: `Class ${classNumber} Deep Concept Tutor`,
        subject: 'Physics',
        chapter: classNumber === 11 ? 'Work, Energy and Rotational Motion' : 'Optics and Modern Physics',
        mode: 'TUTOR',
        difficulty: 'Medium',
        questionCount: 5,
        challengeType: 'Guided Tutor Check',
        description: `Resolve tough Class ${classNumber} derivations and doubts step by step.`,
      },
    ],
  };
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  rarity: BadgeRarity;
  iconKey: string;
  xpBonus: number;
  coinBonus: number;
  metricKey?:
    | 'totalQuizzesCompleted'
    | 'totalChaptersCompleted'
    | 'totalTutorSessions'
    | 'totalRevisionsCompleted'
    | 'totalMathQuestionsSolved'
    | 'totalScienceQuizzesCompleted'
    | 'currentStreak'
    | 'currentLevel';
  threshold?: number;
}

export const INITIAL_ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_step',
    title: 'First Step',
    description: 'Complete your first meaningful learning session.',
    rarity: 'Common',
    iconKey: 'footprints',
    xpBonus: 15,
    coinBonus: 5,
  },
  {
    id: 'quiz_starter',
    title: 'Quiz Starter',
    description: 'Complete your first syllabus quiz.',
    rarity: 'Common',
    iconKey: 'brain',
    xpBonus: 15,
    coinBonus: 5,
  },
  {
    id: 'perfect_scholar',
    title: 'Perfect Scholar',
    description: 'Achieve 100% accuracy in a verified quiz.',
    rarity: 'Epic',
    iconKey: 'sparkles',
    xpBonus: 35,
    coinBonus: 15,
  },
  {
    id: 'consistent_learner',
    title: 'Consistent Learner',
    description: 'Maintain 7 active study days.',
    rarity: 'Rare',
    iconKey: 'flame',
    xpBonus: 40,
    coinBonus: 15,
  },
  {
    id: 'knowledge_explorer',
    title: 'Knowledge Explorer',
    description: 'Complete 10 chapters across your subjects.',
    rarity: 'Epic',
    iconKey: 'compass',
    xpBonus: 50,
    coinBonus: 20,
  },
  {
    id: 'mathematics_master',
    title: 'Mathematics Master',
    description: 'Solve 50 verified Mathematics questions.',
    rarity: 'Epic',
    iconKey: 'calculator',
    xpBonus: 50,
    coinBonus: 20,
  },
  {
    id: 'science_genius',
    title: 'Science Genius',
    description: 'Complete 20 Science quizzes.',
    rarity: 'Epic',
    iconKey: 'atom',
    xpBonus: 50,
    coinBonus: 20,
  },
  {
    id: 'revision_champion',
    title: 'Revision Champion',
    description: 'Complete 20 verified revision sessions.',
    rarity: 'Rare',
    iconKey: 'layers',
    xpBonus: 45,
    coinBonus: 15,
  },
  {
    id: 'chapter_master',
    title: 'Chapter Master',
    description: 'Complete a full chapter mastery challenge with 80%+ accuracy.',
    rarity: 'Rare',
    iconKey: 'award',
    xpBonus: 35,
    coinBonus: 12,
  },
  {
    id: 'learning_legend',
    title: 'Learning Legend',
    description: 'Reach Level 50 on your learning journey.',
    rarity: 'Legendary',
    iconKey: 'crown',
    xpBonus: 100,
    coinBonus: 40,
  },
];

export type CosmeticCategory =
  | 'profile_theme'
  | 'profile_frame'
  | 'avatar_accessory'
  | 'dashboard_appearance'
  | 'achievement_style';

export interface CosmeticItem {
  id: string;
  name: string;
  category: CosmeticCategory;
  costCoins: number;
  description: string;
  previewClass: string;
  accentHex: string;
  minLevel?: number;
  rarity?: BadgeRarity;
}

export const COSMETIC_CATALOG: CosmeticItem[] = [
  {
    id: 'theme_deep_navy',
    name: 'Deep Navy Scholar',
    category: 'profile_theme',
    costCoins: 25,
    description: 'Deep navy slate backdrop with crisp blue highlights.',
    previewClass: 'from-slate-900 via-blue-950 to-indigo-950',
    accentHex: '#1E3A8A',
  },
  {
    id: 'theme_royal_violet',
    name: 'Royal Violet Nebula',
    category: 'profile_theme',
    costCoins: 40,
    description: 'Rich violet-to-indigo academic header gradient.',
    previewClass: 'from-indigo-900 via-violet-800 to-purple-900',
    accentHex: '#7C3AED',
  },
  {
    id: 'theme_emerald_academy',
    name: 'Emerald Academy',
    category: 'profile_theme',
    costCoins: 45,
    description: 'Focused forest emerald & teal scholarly banner.',
    previewClass: 'from-emerald-900 via-teal-800 to-slate-900',
    accentHex: '#059669',
  },
  {
    id: 'frame_sapphire_ring',
    name: 'Sapphire Halo Frame',
    category: 'profile_frame',
    costCoins: 30,
    description: 'Luminous sapphire border ring for your profile avatar.',
    previewClass: 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    accentHex: '#2563EB',
  },
  {
    id: 'frame_golden_laurel',
    name: 'Golden Laurel Frame',
    category: 'profile_frame',
    costCoins: 60,
    description: 'Gold reward accent border celebrating top milestones.',
    previewClass: 'ring-2 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_16px_rgba(245,158,11,0.35)]',
    accentHex: '#F59E0B',
  },
  {
    id: 'frame_violet_prism',
    name: 'Violet Prism Frame',
    category: 'profile_frame',
    costCoins: 75,
    description: 'Subtle glowing violet ring for dedicated scholars.',
    previewClass: 'ring-2 ring-violet-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-[0_0_16px_rgba(124,58,237,0.35)]',
    accentHex: '#7C3AED',
  },
  {
    id: 'acc_scholar_cap',
    name: 'Scholar Crest Pin',
    category: 'avatar_accessory',
    costCoins: 35,
    description: 'Displays a Graduation Crest mark beside your name.',
    previewClass: 'text-blue-500',
    accentHex: '#2563EB',
  },
  {
    id: 'acc_golden_quill',
    name: 'Golden Quill Emblem',
    category: 'avatar_accessory',
    costCoins: 55,
    description: 'Honors dedicated note-takers and revisionists.',
    previewClass: 'text-amber-500',
    accentHex: '#D97706',
  },
  {
    id: 'dash_navy_glass',
    name: 'Midnight Glass Accent',
    category: 'dashboard_appearance',
    costCoins: 50,
    description: 'Adds a refined deep-navy glass header glow on your dashboard.',
    previewClass: 'from-slate-900 via-indigo-950 to-slate-900',
    accentHex: '#312E81',
  },
  {
    id: 'ach_showcase_gold',
    name: 'Gold Showcase Display',
    category: 'achievement_style',
    costCoins: 40,
    description: 'Frames unlocked badges in brushed gold showcase borders.',
    previewClass: 'border-amber-300 dark:border-amber-700/80',
    accentHex: '#EAB308',
  },
];

export interface MissionProgressItem {
  id: string;
  period: 'daily' | 'weekly';
  periodKey: string; // YYYY-MM-DD or YYYY-Www
  title: string;
  description: string;
  targetType:
    | 'tutor_session'
    | 'quiz_complete'
    | 'math_questions'
    | 'science_quiz'
    | 'chapter_complete'
    | 'revision_session'
    | 'study_goal'
    | 'practice_questions'
    | 'high_accuracy_quiz';
  targetCount: number;
  currentCount: number;
  xpReward: number;
  coinReward: number;
  completed: boolean;
  rewardClaimed: boolean;
  classNumber: StudentClassNumber;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalWeekKey(date = new Date()): string {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((copy.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildMissionsForStudent(
  classNumber: StudentClassNumber,
  dateKey: string,
  weekKey: string,
  config: RewardRuleConfig = DEFAULT_REWARD_CONFIG
): MissionProgressItem[] {
  const dailyXp = config.dailyMissionXp;
  const dailyCoins = config.dailyMissionCoins;
  const weeklyXp = config.weeklyChallengeXp;
  const weeklyCoins = config.weeklyChallengeCoins;

  const daily: MissionProgressItem[] =
    classNumber === 8
      ? [
          {
            id: `daily_${dateKey}_tutor`,
            period: 'daily',
            periodKey: dateKey,
            title: 'AI Tutor Discovery Session',
            description: 'Complete 1 AI Tutor session with a knowledge check.',
            targetType: 'tutor_session',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_math10`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Class 8 Maths Puzzle Sprint',
            description: 'Solve 10 Mathematics questions in quizzes or practice.',
            targetType: 'math_questions',
            targetCount: 10,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_science_quiz`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Science Discovery Quiz',
            description: 'Complete 1 Class 8 Science quiz.',
            targetType: 'science_quiz',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
        ]
      : classNumber === 9
      ? [
          {
            id: `daily_${dateKey}_chapter`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Scholar Chapter Focus',
            description: 'Complete 1 chapter study summary or revision session.',
            targetType: 'revision_session',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_accuracy80`,
            period: 'daily',
            periodKey: dateKey,
            title: '80%+ Concept Accuracy',
            description: 'Score at least 80% in a Class 9 chapter quiz.',
            targetType: 'high_accuracy_quiz',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_study_goal`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Scheduled Study Goal',
            description: 'Complete 1 verified study planner task or daily goal.',
            targetType: 'study_goal',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
        ]
      : classNumber === 10
      ? [
          {
            id: `daily_${dateKey}_revision`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Board Chapter Revision',
            description: 'Revise 1 full chapter with flashcards or revision checklist.',
            targetType: 'revision_session',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_board_q20`,
            period: 'daily',
            periodKey: dateKey,
            title: '20 Board-Style Questions',
            description: 'Solve 20 Class 10 board-pattern quiz or practice questions.',
            targetType: 'practice_questions',
            targetCount: 20,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_quiz`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Timed Board Mock Quiz',
            description: 'Complete 1 timed board-style quiz.',
            targetType: 'quiz_complete',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
        ]
      : [
          {
            id: `daily_${dateKey}_tutor`,
            period: 'daily',
            periodKey: dateKey,
            title: 'AI Tutor Learning Session',
            description: 'Complete 1 AI Tutor session with a verified check.',
            targetType: 'tutor_session',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_quiz`,
            period: 'daily',
            periodKey: dateKey,
            title: `Class ${classNumber} Quiz Check`,
            description: `Complete 1 curriculum-aligned Class ${classNumber} quiz.`,
            targetType: 'quiz_complete',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
          {
            id: `daily_${dateKey}_goal`,
            period: 'daily',
            periodKey: dateKey,
            title: 'Daily Study Goal',
            description: 'Complete 1 scheduled timetable session or revision goal.',
            targetType: 'study_goal',
            targetCount: 1,
            currentCount: 0,
            xpReward: dailyXp,
            coinReward: dailyCoins,
            completed: false,
            rewardClaimed: false,
            classNumber,
          },
        ];

  const weekly: MissionProgressItem[] = [
    {
      id: `weekly_${weekKey}_chapters`,
      period: 'weekly',
      periodKey: weekKey,
      title: 'Five-Chapter Weekly Milestone',
      description: 'Complete 5 chapter-learning activities this week.',
      targetType: 'chapter_complete',
      targetCount: 5,
      currentCount: 0,
      xpReward: weeklyXp,
      coinReward: weeklyCoins,
      completed: false,
      rewardClaimed: false,
      classNumber,
    },
    {
      id: `weekly_${weekKey}_practice50`,
      period: 'weekly',
      periodKey: weekKey,
      title: '50 Verified Practice Questions',
      description: 'Answer 50 verified quiz or practice questions this week.',
      targetType: 'practice_questions',
      targetCount: 50,
      currentCount: 0,
      xpReward: weeklyXp,
      coinReward: weeklyCoins,
      completed: false,
      rewardClaimed: false,
      classNumber,
    },
    {
      id: `weekly_${weekKey}_revisions`,
      period: 'weekly',
      periodKey: weekKey,
      title: 'Three Revision Sessions',
      description: 'Finish 3 structured flashcard or note revision sessions.',
      targetType: 'revision_session',
      targetCount: 3,
      currentCount: 0,
      xpReward: weeklyXp,
      coinReward: weeklyCoins,
      completed: false,
      rewardClaimed: false,
      classNumber,
    },
    {
      id: `weekly_${weekKey}_accuracy`,
      period: 'weekly',
      periodKey: weekKey,
      title: 'High-Accuracy Streak',
      description: 'Score 80% or higher on 3 separate quizzes this week.',
      targetType: 'high_accuracy_quiz',
      targetCount: 3,
      currentCount: 0,
      xpReward: weeklyXp,
      coinReward: weeklyCoins,
      completed: false,
      rewardClaimed: false,
      classNumber,
    },
  ];

  return [...daily, ...weekly];
}

export interface GamificationTransaction {
  id: string;
  idempotencyKey: string;
  uid: string;
  activityType: GamificationActivityType | 'achievement_unlock' | 'cosmetic_purchase';
  title: string;
  subject?: string;
  chapter?: string;
  xpDelta: number;
  coinsDelta: number;
  createdAt: number;
  verified: boolean;
  receiptSignature?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface UnlockedAchievementRecord {
  achievementId: string;
  title: string;
  description: string;
  rarity: BadgeRarity;
  iconKey: string;
  unlockedAt: number;
}

export interface SubjectPerformanceStats {
  subject: string;
  quizzesCompleted: number;
  questionsAnswered: number;
  correctAnswers: number;
  accuracyPercent: number;
  chaptersCompleted: number;
  revisionsCompleted: number;
  lastStudiedAt: number;
  weakTopics: string[];
}

export interface ExamMockRecord {
  id: string;
  subject: string;
  chapter: string;
  classNumber: StudentClassNumber;
  board: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  durationSeconds: number;
  completedAt: number;
}

export interface GamificationProfileState {
  uid: string;
  displayName: string;
  classNumber: StudentClassNumber;
  board: string;
  totalXP: number;
  availableCoins: number;
  currentLevel: number;
  currentRank: string;
  currentStreak: number;
  longestStreak: number;
  lastStudyDate: string;
  totalGamesPlayed: number;
  totalQuizzesCompleted: number;
  totalChaptersCompleted: number;
  totalTutorSessions: number;
  totalRevisionsCompleted: number;
  totalMathQuestionsSolved: number;
  totalScienceQuizzesCompleted: number;
  totalPracticeQuestionsSolved: number;
  totalStudyGoalsCompleted: number;
  leaderboardOptOut: boolean;
  isDemoAccount?: boolean;
  equippedCosmetics: Partial<Record<CosmeticCategory, string>>;
  ownedCosmetics: string[];
  achievements: UnlockedAchievementRecord[];
  missions: MissionProgressItem[];
  completedAiTasks?: Record<string, string[]>;
  subjectStats: Record<string, SubjectPerformanceStats>;
  examMockHistory: ExamMockRecord[]; // Academic marks kept strictly separate from XP/Coins
  updatedAt: number;
}

export interface GamificationLeaderboardEntry {
  uid: string;
  displayName: string;
  classNumber: StudentClassNumber;
  board: string;
  subject?: string;
  totalXP: number;
  periodXP: number;
  currentLevel: number;
  currentRank: string;
  quizzesCompleted: number;
  averageAccuracy: number;
  equippedFrame?: string;
  updatedAt: number;
}

export interface AdminAuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  summary: string;
  createdAt: number;
}
