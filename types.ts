
export enum AppMode {
  DASHBOARD = 'DASHBOARD',
  SUMMARY = 'SUMMARY',
  QUIZ = 'QUIZ',
  HOMEWORK = 'HOMEWORK',
  ESSAY = 'ESSAY',
  TUTOR = 'TUTOR',
  PROFILE = 'PROFILE',
  NOTES = 'NOTES',
  SETTINGS = 'SETTINGS',
  ABOUT = 'ABOUT',
  ID_CARD = 'ID_CARD',
  TIMER = 'TIMER',
  PRIVACY = 'PRIVACY',
  TERMS = 'TERMS',
  NOTIFICATIONS = 'NOTIFICATIONS',
  SHARED_CONTENT = 'SHARED_CONTENT',
  GROUPS = 'GROUPS',
  FRIENDS = 'FRIENDS',
  GROUP_INVITE = 'GROUP_INVITE',
  REWARDS = 'REWARDS',
  PLUGIN = 'PLUGIN',
}

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export interface HomeworkFile {
  name: string;
  type: string;
  dataUrl: string;
}

export interface StudyRequestData {
  subject: string;
  gradeClass: string;
  board: string;
  language: string;
  chapterName: string;
  author?: string;
  questionCount?: number;
  maxCharacters?: number;
  difficulty?: DifficultyLevel;
  homeworkQuery?: string;
}

export interface QuizQuestion {
  question: string;
  imageUrl?: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  answerKeyExplanation?: string;
}

export interface SharedQuizPayload {
  questions: QuizQuestion[];
  userScore?: number;
  totalQuestions?: number;
  percentage?: number;
  userAnswers?: (number | null)[] | Record<number, number>;
  submitterName?: string;
  submitterAvatar?: string;
  submitterUid?: string;
  completedAt?: number;
  subject?: string;
  gradeClass?: string;
  chapterName?: string;
  quizCompleted?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  images?: string[];
  timestamp: number;
  id?: string;
  suggestions?: string[];
  practiceQuestions?: QuizQuestion[];
  practiceAnswers?: Record<number, number>;
}

export interface HistoryItem {
  id: string;
  type: AppMode;
  title: string;
  subtitle: string;
  timestamp: number;
  content?: any;
  formData?: StudyRequestData;
  score?: number;
}

export interface UserProfile {
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  sjTutorId?: string;
  username?: string;
  linkedProviders?: string[];
  displayName: string;
  name?: string;
  fullName?: string;
  phoneNumber: string;
  institution: string;
  grade?: string;
  board?: string;
  bio: string;
  photoURL?: string;
  language?: string;
  learningGoal?: string;
  learningStyle?: 'Visual' | 'Auditory' | 'Reading/Writing' | 'Kinesthetic';
  credits: number;
  planType?: 'Free' | 'Starter' | 'Scholar' | 'Achiever' | 'Academic Pro';
  provider?: string;
  planActivatedAt?: number;
  planExpiryDate?: number;
  planDurationLabel?: string;
  isGoogleFreeYear?: boolean;
  phoneVerified?: boolean;
  registrationNumber?: string;
  dob?: string;
  country?: string;
  state?: string;
  district?: string;
  streetAddress?: string;
  zipCode?: string;
  hearAboutUs?: string;
  hearAboutUsDetail?: string;
  claimedOffers?: number[];
  emblems?: string[];
  hasCompletedOnboarding?: boolean;
  isRegisteredInFirestore?: boolean;
  trialStartDate?: number;
  streak?: number;
  currentStreak?: number;
  highestStreak?: number;
  lastStudyDate?: string;
  lastStudyTimestamp?: number;
  streakHistory?: string[];
  streakFreezes?: number;
  streakFreezeDates?: string[];
  claimedStreakRewards?: number[];
  twoFactorEnabled?: boolean;
  twoFactorPassword?: string;
  pinLockEnabled?: boolean;
  securityPin?: string;
  securityPinLength?: 4 | 6;
  parentFocusPinHash?: string;
  biometricsEnabled?: boolean;
  securityQuestion?: string;
  securityAnswer?: string;
  securityQuestionSetAt?: number;
  accountType?: 'student' | 'official_demo';
  isDemoAccount?: boolean;
  academicProfile?: string;
  dobIsDemoData?: boolean;
  phoneIsUnverifiedPlaceholder?: boolean;
  supportEmail?: string;
  userSettings?: Partial<UserSettings>;
  lastProfileUpdate?: number;
  lastActivityDate?: string;
  createdAt?: number | any;
  updatedAt?: number | any;
}

export type AuthProviderType = 'google' | 'apple' | 'yahoo' | 'github' | 'email_password' | 'email_link' | 'sj_tutor_ai_id';

export interface LinkedIdentity {
  id?: string;
  userId: string;
  provider: AuthProviderType;
  providerUserId: string;
  providerEmail?: string;
  verified: boolean;
  createdAt: number;
}

export interface SjTutorIdAccount {
  sjTutorId: string;
  userId: string;
  displayName: string;
  email?: string;
  passwordHash: string;
  twoStepEnabled: boolean;
  twoStepSecret?: string;
  createdAt: number;
  updatedAt: number;
}

export type RingtoneStyle = 
  | 'Modern Chime' 
  | 'Classic Phone' 
  | 'Melodic Marimba' 
  | 'Cosmic Synth' 
  | 'Gentle Zen' 
  | 'Energetic Pulse';

export interface UserSettings {
  learning: {
    preferredSubject: string;
    grade: string;
    difficulty: DifficultyLevel;
    language: string;
    dailyGoalMins: number;
  };
  aiTutor: {
    personality: 'Friendly' | 'Professional' | 'Strict';
    explanationStyle: 'Short & Simple' | 'Detailed' | 'Step-by-step';
    answerFormat: 'Text Only' | 'Text + Examples' | 'Text + Code';
    followUp: boolean;
    memory: boolean;
  };
  chat: {
    autoSave: boolean;
    fontSize: 'Small' | 'Medium' | 'Large';
    voiceOutput: boolean;
    typingIndicator: boolean;
  };
  notifications: {
    studyReminders: boolean;
    examAlerts: boolean;
    aiTips: boolean;
    push: boolean;
  };
  appearance: {
    theme: 'Light' | 'Dark' | 'System';
    animations: boolean;
    primaryColor: 'Sapphire' | 'Gold' | 'Blue' | 'Emerald' | 'Violet' | 'Rose';
    fontFamily: 'Plus Jakarta Sans' | 'Inter' | 'Roboto' | 'Open Sans';
  };
  privacy: {
    twoFactor: boolean;
    twoFactorPassword?: string;
    pinLock: boolean;
    appLock: boolean;
    pin?: string;
    pinLength?: 4 | 6;
    biometrics?: boolean;
    securityQuestion?: string;
    securityAnswer?: string;
  };
  calls: {
    ringtone: RingtoneStyle;
    ringtoneVolume: number; // 0 to 100
    ringbackStyle: 'Standard' | 'Melodic' | 'Subtle';
    vibrateOnCall: boolean;
    enableSoundAlerts: boolean;
  };
}

export type NoteStatus = 'New' | 'Revised' | 'Mastered';
export type NoteTemplate = 'Theory' | 'Formula' | 'Q&A' | 'Revision' | 'Blank';

export interface NoteFolder {
  id: string;
  name: string;
  color: string; // e.g. 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'teal'
  icon: string; // emoji e.g. '📁' | '📐' | '🔬' | '📖' | '🧪' | '🎯' | '💡'
  description?: string;
  createdAt: number;
}

export const DEFAULT_NOTE_FOLDERS: NoteFolder[] = [
  { id: 'folder-general', name: 'General Notes', color: 'indigo', icon: '📁', description: 'Quick notes, ideas, and general study material', createdAt: 1 },
  { id: 'folder-math', name: 'Mathematics & Formulas', color: 'sky', icon: '📐', description: 'Theorems, algebra formulas, calculus steps', createdAt: 2 },
  { id: 'folder-science', name: 'Science & Lab', color: 'emerald', icon: '🔬', description: 'Physics, chemistry, biology concepts and diagrams', createdAt: 3 },
  { id: 'folder-humanities', name: 'History & Literature', color: 'amber', icon: '📖', description: 'Chronologies, essay outlines, book analyses', createdAt: 4 },
  { id: 'folder-revision', name: 'Exam Revision', color: 'rose', icon: '🎯', description: 'High-yield flashnotes, key questions, cheat sheets', createdAt: 5 },
];

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  subject: string;
  chapter: string;
  template: NoteTemplate;
  status: NoteStatus;
  isFavorite: boolean;
  date: number;
  tags: string[];
  folder?: string;
}

export interface ReminderItem {
  id: string;
  task: string;
  dueTime: string;
  completed: boolean;
}

export interface TimetableEntry {
  day: string;
  date: string;
  slots: { time: string; activity: string; subject: string }[];
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL?: string;
  totalScore: number;
  quizzesCompleted: number;
  highestScore: number;
  lastActive: number;
}

export const INITIAL_FORM_DATA: StudyRequestData = {
  subject: '',
  gradeClass: '',
  board: '',
  language: 'English',
  chapterName: '',
  author: '',
  questionCount: 5,
  maxCharacters: 5000,
  difficulty: 'Medium',
};

export const DEFAULT_SETTINGS: UserSettings = {
  learning: {
    preferredSubject: 'Science',
    grade: '10th',
    difficulty: 'Medium',
    language: 'English',
    dailyGoalMins: 30,
  },
  aiTutor: {
    personality: 'Friendly',
    explanationStyle: 'Detailed',
    answerFormat: 'Text + Examples',
    followUp: true,
    memory: true,
  },
  chat: {
    autoSave: true,
    fontSize: 'Medium',
    voiceOutput: false,
    typingIndicator: true,
  },
  notifications: {
    studyReminders: true,
    examAlerts: true,
    aiTips: true,
    push: true,
  },
  appearance: {
    theme: 'Light',
    animations: true,
    primaryColor: 'Sapphire',
    fontFamily: 'Plus Jakarta Sans',
  },
  privacy: {
    twoFactor: false,
    twoFactorPassword: '',
    pinLock: false,
    appLock: false,
    pin: '',
    pinLength: 4,
    biometrics: false,
    securityQuestion: '',
    securityAnswer: '',
  },
  calls: {
    ringtone: 'Modern Chime',
    ringtoneVolume: 80,
    ringbackStyle: 'Standard',
    vibrateOnCall: true,
    enableSoundAlerts: true,
  },
};

export const SJTUTOR_LOGO_URL = "https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg";
export const SJTUTOR_AVATAR = "https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg";
export const SJTUTOR_AVATAR_REMOTE = "https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg";
export const SJTUTOR_AVATAR_IBB = "https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg";
export const SJTUTOR_LOGO_PAGE_LINK = "https://ibb.co/JwjQxgfg";

export interface GroupPollOption {
  id: string;
  text: string;
  votes: string[]; // array of user UIDs
}

export interface GroupPoll {
  question: string;
  options: GroupPollOption[];
  allowMultiple?: boolean;
  createdBy: string;
}

export interface GroupMember {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: 'admin' | 'member';
  joinedAt: number;
  canMessage?: boolean;
  lastActive?: number;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  isAi?: boolean;
  text: string;
  timestamp: number;
  type: 'text' | 'image' | 'poll' | 'system' | 'note' | 'voice';
  mediaUrl?: string;
  voiceUrl?: string;
  noteData?: { title: string; content: string; subject?: string };
  pollData?: GroupPoll;
  replyTo?: { id: string; senderName: string; text: string };
  reactions?: Record<string, string[]>; // { "👍": ["uid1"] }
  status?: 'sent' | 'delivered' | 'read';
}

export interface StudyGroup {
  id: string;
  name: string;
  slug?: string;
  description: string;
  subject: string;
  gradeClass?: string;
  iconEmoji?: string;
  iconUrl?: string;
  bgColor?: string;
  createdBy: string;
  creatorName: string;
  createdAt: number;
  updatedAt: number;
  members: Record<string, GroupMember>;
  invitedMembers?: Record<string, { uid: string; displayName: string; photoURL?: string; invitedAt: number; invitedBy: string; isFriend?: boolean }>;
  memberCount: number;
  isPublic: boolean;
  onlyAdminsCanMessage?: boolean;
  inviteCode: string;
  pinnedMessageId?: string;
  pinnedMessageText?: string;
  joinRequests?: Record<string, { uid: string; displayName: string; photoURL?: string; requestedAt: number }>;
  onlyAdminsCanPost?: boolean;
  onlyAdminsCanEditInfo?: boolean;
  lastMessage?: {
    text: string;
    senderName: string;
    timestamp: number;
  };
  chatBgImage?: string;
  chatBgColor?: string;
  chatBgOverlay?: number; // 0 to 1
  chatBgBlur?: number; // 0 to 20 px
}

export interface ChatBackgroundConfig {
  imageUrl?: string;
  bgColor?: string;
  overlayOpacity?: number; // 0 to 1
  blur?: number; // px
  themePreset?: string;
}

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export interface Friendship {
  id: string;
  users: string[]; // [uid1, uid2]
  status: FriendshipStatus;
  requestedBy: string; // UID of requester
  createdAt: number;
  updatedAt: number;
  userDetails?: Record<string, {
    uid: string;
    displayName: string;
    photoURL?: string;
    email?: string;
    registrationNumber?: string;
    institution?: string;
    grade?: string;
  }>;
}

export interface DirectMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  timestamp: number;
  type: 'text' | 'image' | 'voice' | 'note' | 'system';
  mediaUrl?: string;
  voiceUrl?: string;
  noteData?: { title: string; content: string; subject?: string };
  replyTo?: { id: string; senderName: string; text: string };
  reactions?: Record<string, string[]>; // { "👍": ["uid1"] }
  status?: 'sent' | 'delivered' | 'read';
}

export interface DirectChat {
  id: string;
  participants: string[]; // [uid1, uid2]
  participantDetails: Record<string, {
    uid: string;
    displayName: string;
    photoURL?: string;
    email?: string;
    registrationNumber?: string;
    lastActive?: number;
  }>;
  lastMessage?: {
    text: string;
    senderId: string;
    senderName: string;
    timestamp: number;
    read?: boolean;
  };
  unreadCount?: Record<string, number>; // { [uid]: count }
  clearedAt?: Record<string, number>; // { [uid]: timestamp }
  createdAt: number;
  updatedAt: number;
  chatBgImage?: string;
  chatBgColor?: string;
  chatBgOverlay?: number;
  chatBgBlur?: number;
}

export type TimerStateType = 'IDLE' | 'RUNNING' | 'PAUSED';

export interface UserTimerState {
  timerState: TimerStateType;
  timeLeftMs: number;
  initialTimeMs: number;
  expectedEndTime: number | null;
  isFocusModeActive: boolean;
  selectedApps: string[];
  inputH: string;
  inputM: string;
  inputS: string;
  updatedAt: number;
  deviceId?: string;
}

export interface StudySessionRecord {
  id?: string;
  date: string;
  duration: number;
  completed: boolean;
  focusMode: boolean;
  timestamp?: number;
}

export type CallType = 'audio' | 'video';

export type DirectCallStatus = 'ringing' | 'connected' | 'ended' | 'declined' | 'busy' | 'missed';

export interface DirectCall {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  receiverId: string;
  receiverName: string;
  receiverAvatar?: string;
  type: CallType;
  status: DirectCallStatus;
  startedAt: number;
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  callerCandidates?: any[];
  receiverCandidates?: any[];
  callerMuted?: boolean;
  receiverMuted?: boolean;
  callerVideoOff?: boolean;
  receiverVideoOff?: boolean;
  connectedAt?: number;
  endedAt?: number;
  duration?: number;
}

export interface GroupCallParticipant {
  uid: string;
  displayName: string;
  photoURL?: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isAudioMuted?: boolean;
  isVideoMuted?: boolean;
  isScreenSharing: boolean;
  isHandRaised: boolean;
  joinedAt: number;
  role?: 'host' | 'participant';
}

export interface GroupCall {
  id: string;
  groupId: string;
  groupName: string;
  hostUid: string;
  hostId?: string;
  hostName: string;
  type: CallType;
  status: 'active' | 'ended';
  startedAt: number;
  endedAt?: number;
  participants: Record<string, GroupCallParticipant>;
}

export type TimetablePlanType =
  | 'Daily Study Timetable'
  | 'Weekly Study Timetable'
  | 'Exam Preparation Timetable'
  | 'Holiday Timetable'
  | 'Custom Timetable';

export type TimetableSubjectDifficulty = 'Easy' | 'Medium' | 'Difficult';
export type TimetableConfidenceLevel = 'Strong' | 'Average' | 'Needs Improvement';
export type TimetablePriorityLevel = 'Low' | 'Medium' | 'High';

export interface TimetableSubjectConfig {
  id: string;
  name: string;
  targetHours: number; // hours per day or week
  targetMode: 'daily' | 'weekly';
  difficulty: TimetableSubjectDifficulty;
  confidence: TimetableConfidenceLevel;
  priority: TimetablePriorityLevel;
  color: string; // e.g. 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'indigo' | 'orange'
}

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export interface TimeWindow {
  id: string;
  label: string;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  type: 'study' | 'school' | 'coaching' | 'travel' | 'unavailable';
  days: DayOfWeek[];
}

export interface TimetableAvailabilityConfig {
  preset: 'Morning Study' | 'Evening Study' | 'Full-Day Holiday Study' | 'Custom Schedule';
  preferredDays: DayOfWeek[];
  morningAvailable: boolean;
  afternoonAvailable: boolean;
  eveningAvailable: boolean;
  nightAvailable: boolean;
  studyStartTime: string;
  studyEndTime: string;
  schoolStartTime: string;
  schoolEndTime: string;
  hasSchoolHours: boolean;
  coachingStartTime: string;
  coachingEndTime: string;
  hasCoachingHours: boolean;
  travelMinutesPerDay: number;
  customWindows: TimeWindow[];
}

export interface TimetableBreakPreferences {
  sessionDurationMinutes: 25 | 30 | 45 | 60 | 90;
  maxContinuousStudyMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  lunchBreakTime: string;
  lunchBreakDuration: number;
  dinnerBreakTime: string;
  dinnerBreakDuration: number;
  sleepStartTime: string;
  sleepEndTime: string;
  revisionFrequency: 'Daily' | 'Every 2 Days' | 'Weekly' | 'Weekends Only';
  autoInsertBreaks: boolean;
}

export interface SubjectExamDateItem {
  subject: string;
  examDate: string;
  chaptersToComplete: string;
}

export interface TimetableExamInfo {
  examName: string;
  examStartDate: string;
  examEndDate: string;
  revisionRequirements: string;
  syllabusNotes: string;
  subjectExams: SubjectExamDateItem[];
}

export type TimetableSessionType =
  | 'Study'
  | 'Revision'
  | 'Practice'
  | 'Break'
  | 'Assessment';

export type ReminderOffsetType = 'none' | 'at_time' | '5m' | '10m' | '15m' | 'custom';

export interface SmartTimetableSession {
  id: string;
  day: DayOfWeek;
  date?: string; // optional YYYY-MM-DD
  startTime: string; // "HH:MM" 24h
  endTime: string;   // "HH:MM" 24h
  durationMinutes: number;
  subject: string;
  topic: string;
  sessionType: TimetableSessionType;
  color: string;
  completed: boolean;
  completedAt?: number;
  notes?: string;
  reminderOffset?: ReminderOffsetType;
  customReminderMinutes?: number;
  reminderId?: string;
}

export interface SmartTimetable {
  id: string;
  name: string;
  gradeClass: string;
  board: string;
  planType: TimetablePlanType;
  templateId?: string;
  isActive: boolean;
  isArchived: boolean;
  subjects: TimetableSubjectConfig[];
  availability: TimetableAvailabilityConfig;
  breakPreferences: TimetableBreakPreferences;
  examInfo: TimetableExamInfo;
  sessions: SmartTimetableSession[];
  aiAdvice?: string;
  conflictWarning?: string;
  createdAt: number;
  updatedAt: number;
}


