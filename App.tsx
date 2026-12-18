import React, { useState, useEffect, useRef } from "react";
import {
  AppMode,
  StudyRequestData,
  INITIAL_FORM_DATA,
  QuizQuestion,
  HistoryItem,
  UserProfile,
  SJTUTOR_AVATAR,
  HomeworkFile,
  DirectCall,
  GroupCall,
  NoteItem,
} from "./types";
import { calculateProfileCompletion } from "./utils/profileUtils";
import InputForm from "./components/InputForm";
import QRScanner from "./components/QRScanner";
import ResultsView from "./components/ResultsView";
import QuizView from "./components/QuizView";
import TutorChat from "./components/TutorChat";
import ProfileView from "./components/ProfileView";
import Auth from "./components/Auth";
import { BigScreenSignUpPage } from "./components/auth/BigScreenSignUpPage";
import { getDeviceRegisteredUser } from "./utils/registrationDetection";
import SharedLockScreen from "./components/SharedLockScreen";
import PremiumModal from "./components/PremiumModal";
import LoadingState from "./components/LoadingState";
import SplashScreen from "./components/SplashScreen";
import DashboardSkeleton from "./components/DashboardSkeleton";
import DashboardTransition from "./components/DashboardTransition";
import StudentDashboardCharts from "./components/StudentDashboardCharts";
import NotesView from "./components/NotesView";
import GroupsView from "./components/GroupsView";
import { DirectChatView } from "./components/DirectChatView";
import GroupInviteView from "./components/GroupInviteView";
import { CallModal } from "./components/CallModal";
import { subscribeToIncomingCalls, declineDirectCall } from "./services/webrtcService";
import { NotificationService } from "./services/notificationService";
import SettingsView from "./components/SettingsView";
import AboutView from "./components/AboutView";
import AboutModal from "./components/AboutModal";
import ShortcutsModal from "./components/ShortcutsModal";
import IdCardView from "./components/IdCardView";
import LandingPage from "./components/LandingPage";
import StudyTimerView from "./components/StudyTimerView";
import PrivacyPolicyView from "./components/PrivacyPolicyView";
import TermsOfServiceView from "./components/TermsOfServiceView";
import NotificationsView from "./components/NotificationsView";
import { useNotifications } from "./components/NotificationContext";
import NotificationDropdown from "./components/NotificationDropdown";
import Tutorial from "./components/Tutorial";
import { useStreak } from "./components/StreakContext";
import { useGamification } from "./components/GamificationContext";
import RewardsStoreView from "./components/RewardsStoreView";
import { PluginHubView } from "./components/PluginHubView";
import { ShoppingBagCoinIcon } from "./components/ShoppingBagCoinIcon";
import { EquippedAvatarCrest } from "./components/RewardArtwork";
import { safeLocalStorageSet } from "./utils/storageGuard";
import { FloatingStreakWidget } from "./components/FloatingStreakWidget";
import { DeepWorkFocusMode } from "./components/DeepWorkFocusMode";
import { StreakRewardModal } from "./components/StreakRewardModal";
import { TrialBannerCard, calculateTrialInfo } from "./components/TrialTimerWidget";
import { SharedContentView } from "./components/SharedContentView";
import { PublicShareViewer } from "./components/PublicShareViewer";
import { DevicesModal } from "./components/DevicesModal";
import { DeviceService, DeviceSession, getCurrentDeviceId } from "./services/deviceService";
import { SecurityPinLockScreen } from "./components/SecurityPinLockScreen";
import { TwoStepLoginModal } from "./components/TwoStepLoginModal";
import { SecurityPasswordReminderCard } from "./components/SecurityPasswordReminderCard";
import { SecurityPinService } from "./services/securityPinService";
import {
  saveProfileToFirestore,
  saveHistoryItemToFirestore,
  syncHistoryWithFirestore,
  getDeletedHistoryIds,
  createSharedContent,
  getSharedContent,
  deleteSharedContent,
  savePublicTutorSession,
  getPublicTutorSession,
  PublicTutorSessionData,
  saveQuizScoreToLeaderboard,
  deleteHistoryItemFromFirestore,
  getGroupBySlugOrId,
  formatGroupSlug,
  saveNotesToFirestore,
  createFirestoreHistoryId,
  getHistoryItemByIdFromFirestore,
  subscribeToUserFriendships,
} from "./utils/firebaseUtils";
import { PublicTutorChatView } from "./components/PublicTutorChatView";
import Logo from "./components/Logo";
import { GeminiService } from "./services/geminiService";
import { SettingsService } from "./services/settingsService";
import { SEOService } from "./services/seoService";
import { parseCurrentRoute, syncBrowserUrl } from "./utils/routeUtils";
import { db, auth } from "./firebaseConfig";
import { doc, getDoc, onSnapshot, collection, query, orderBy, limit } from "firebase/firestore";
import {
  getCurrentUserProfile,
  getMembershipByEmail,
  resolveGoogleOneYearPremiumPlan,
  ensureUserDirectoryDoc,
} from "./utils/userService";
import {
  isSocialAuthInProgress,
  isEmailLinkAuthInProgress,
  getCapturedEmailLinkHref,
  clearCapturedEmailLinkHref,
  completePasswordlessEmailLinkSignIn,
} from "./services/authService";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type { User } from "firebase/auth";
import {
  FileText,
  BrainCircuit,
  MessageCircle,
  Sparkles,
  AlertCircle,
  Menu,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  LayoutDashboard,
  ArrowLeft,
  Calendar,
  LogOut,
  Crown,
  Plus,
  Clock,
  Settings,
  Share2,
  CreditCard,
  QrCode,
  Users,
  Eye,
  BookOpen,
  User as UserIcon,
  Bell,
  Copy,
  Sun,
  Moon,
  Search,
  X,
  Trash2,
  Laptop,
  Coins,
  Zap,
  Blocks,
  UserPlus,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

const sanitizeSlug = (str: string) => str ? str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") : "general";

const THEME_COLORS: Record<string, Record<string, string>> = {
  Sapphire: {
    50: "#EFF6FF",
    100: "#DBEAFE",
    200: "#BFDBFE",
    300: "#93C5FD",
    400: "#60A5FA",
    500: "#2563EB",
    600: "#1D4ED8",
    700: "#1E40AF",
    800: "#1E3A8A",
    900: "#172554",
    950: "#0B1633",
  },
  Gold: {
    50: "#FFFAF0",
    100: "#FDF5E6",
    200: "#FEEBC8",
    300: "#FBD38D",
    400: "#F6AD55",
    500: "#D4AF37",
    600: "#B7950B",
    700: "#975A16",
    800: "#744210",
    900: "#742A2A",
    950: "#3B1608",
  },
  Blue: {
    50: "#eff6ff",
    100: "#dbeafe",
    200: "#bfdbfe",
    300: "#93c5fd",
    400: "#60a5fa",
    500: "#3b82f6",
    600: "#2563eb",
    700: "#1d4ed8",
    800: "#1e40af",
    900: "#1e3a8a",
    950: "#172554",
  },
  Emerald: {
    50: "#ecfdf5",
    100: "#d1fae5",
    200: "#a7f3d0",
    300: "#6ee7b7",
    400: "#34d399",
    500: "#10b981",
    600: "#059669",
    700: "#047857",
    800: "#065f46",
    900: "#064e3b",
    950: "#022c22",
  },
  Violet: {
    50: "#f5f3ff",
    100: "#ede9fe",
    200: "#ddd6fe",
    300: "#c4b5fd",
    400: "#a78bfa",
    500: "#8b5cf6",
    600: "#7c3aed",
    700: "#6d28d9",
    800: "#5b21b6",
    900: "#4c1d95",
    950: "#2e1065",
  },
  Rose: {
    50: "#fff1f2",
    100: "#ffe4e6",
    200: "#fecdd3",
    300: "#fda4af",
    400: "#fb7185",
    500: "#f43f5e",
    600: "#e11d48",
    700: "#be123c",
    800: "#9f1239",
    900: "#881337",
    950: "#4c0519",
  },
};

const App: React.FC = () => {
  // Notifications
  const { unreadCount, requestPermission, sendNotification, triggerToast } = useNotifications();
  const sendNotificationRef = useRef(sendNotification);
  useEffect(() => {
    sendNotificationRef.current = sendNotification;
  }, [sendNotification]);

  const { streak: streakData, recordActivity, claimMilestone } = useStreak();
  const {
    profile: gamificationProfile,
    levelInfo: gamificationLevelInfo,
    syncStudentIdentity,
    clearStudentIdentity,
    isQuizOrExamActive,
  } = useGamification();
  const [pendingStreakRewardMilestone, setPendingStreakRewardMilestone] = useState<number | null>(null);

  // Video & Audio Calling States (1-on-1 & Group)
  const [activeDirectCall, setActiveDirectCall] = useState<DirectCall | null>(null);
  const [incomingDirectCall, setIncomingDirectCall] = useState<DirectCall | null>(null);
  const [activeGroupCall, setActiveGroupCall] = useState<GroupCall | null>(null);

  const [pendingGroupInvite, setPendingGroupInvite] = useState<{ groupId: string; inviterName: string; groupName: string } | null>(null);

  const handleNavigateToGroupInvite = (groupId: string, inviterName: string, groupName: string) => {
    setPendingGroupInvite({ groupId, inviterName, groupName });
    setMode(AppMode.GROUP_INVITE);
  };

  // Process group invite and custom group slug link parameters from URL (e.g. /group_name, /invite/:slug, ?groupId=xxx)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname;

    const KNOWN_ROUTES = new Set([
      "", "dashboard", "summary", "summarizer", "summaries", "quiz", "quizzes",
      "homework", "homework-solver", "homework-helper", "essay", "essay-writer",
      "tutor", "ai-tutor", "chat", "tutor-chat", "notes", "smart-notes", "schedule",
      "groups", "study-groups", "id-card", "student-id", "id", "timer", "study-timer",
      "pomodoro", "profile", "account", "my-profile", "settings", "preferences",
      "notifications", "alerts", "about", "about-us", "privacy", "privacy-policy",
      "terms", "terms-of-service", "terms-and-conditions", "login", "signin",
      "signup", "register", "join", "premium", "pricing", "plans", "upgrade",
      "share", "shared", "invite", "group-invite", "api"
    ]);

    const cleanPathSlug = path.replace(/^\//, '').replace(/\/$/, '').toLowerCase();
    const isDirectSlug = !KNOWN_ROUTES.has(cleanPathSlug) && cleanPathSlug.length > 0 && !cleanPathSlug.includes('/');

    const pathInviteCode = path.startsWith("/invite/")
      ? path.substring(8).replace(/\/$/, "")
      : path.startsWith("/group-invite/")
      ? path.substring(14).replace(/\/$/, "")
      : path.startsWith("/group/")
      ? path.substring(7).replace(/\/$/, "")
      : path.startsWith("/groups/")
      ? path.substring(8).replace(/\/$/, "")
      : null;

    const groupIdOrSlug = params.get("groupId") || params.get("groupInvite") || params.get("invite") || params.get("slug") || params.get("group") || pathInviteCode || (isDirectSlug ? cleanPathSlug : null);
    const inviterFromUrl = params.get("inviter") || "A scholar";

    if (groupIdOrSlug) {
      const checkAndRouteGroupInvite = async () => {
        try {
          const groupData = await getGroupBySlugOrId(groupIdOrSlug);
          
          if (groupData) {
            const currentUid = auth.currentUser ? auth.currentUser.uid : (userProfile?.uid || null);
            const isMember = currentUid && groupData.members && !!groupData.members[currentUid];

            if (isMember) {
              // Already a member -> redirect directly to group chat
              localStorage.setItem('sjtutor_active_group_id', groupData.id);
              setMode(AppMode.GROUPS);
              triggerToast('Welcome Back! 🎉', `Opened "${groupData.name}" group chat.`, 'Important Alerts');
            } else {
              // Not a member yet -> open group invite view with Accept/Decline buttons
              setPendingGroupInvite({
                groupId: groupData.id,
                inviterName: inviterFromUrl,
                groupName: groupData.name,
              });
              setMode(AppMode.GROUP_INVITE);
            }
          } else if (pathInviteCode || params.get("groupId") || params.get("groupInvite") || params.get("invite")) {
            triggerToast('Invalid Group Link', 'The group in this link was not found or has been deleted.', 'Important Alerts');
          }
        } catch (err) {
          console.error("Error processing group invite link:", err);
        } finally {
          if (params.get("groupId") || params.get("groupInvite") || params.get("invite")) {
            try {
              window.history.replaceState({}, document.title, window.location.pathname);
            } catch {
              // ignore
            }
          }
        }
      };

      checkAndRouteGroupInvite();
    }
  }, []);

  // Request notification permission on first visit
  useEffect(() => {
    try {
      const hasRequested = localStorage.getItem("has_requested_notif_permission");
      if (!hasRequested) {
        setTimeout(() => {
          requestPermission().then(() => {
            try {
              localStorage.setItem("has_requested_notif_permission", "true");
            } catch {
              // ignore
            }
          }).catch(() => {});
        }, 3000);
      }
    } catch {
      // ignore
    }
  }, [requestPermission]);

  // Initial Route resolution (e.g. /login, /signup, /quiz, /summary, /homework, /notes, /tutor, /profile, /settings, /premium, /about, /privacy, /terms)
  const initialRoute = parseCurrentRoute();

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(initialRoute.isAuthModalOpen);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>(initialRoute.authModalMode);
  const [authPrefilledIdentifier, setAuthPrefilledIdentifier] = useState<string>('');
  const [showDashboardTransition, setShowDashboardTransition] = useState(false);
  const [transitionStudentName, setTransitionStudentName] = useState("Student");
  const [pendingEmailLinkOnboarding, setPendingEmailLinkOnboarding] = useState<any | null>(null);
  const pendingEmailLinkOnboardingRef = useRef<boolean>(false);
  const [isProcessingEmailLink, setIsProcessingEmailLink] = useState<boolean>(() =>
    Boolean(getCapturedEmailLinkHref())
  );
  const [emailLinkConfirmModal, setEmailLinkConfirmModal] = useState<{
    href: string;
    emailInput: string;
    error?: string;
    loading?: boolean;
  } | null>(null);

  const openAuthModal = (
    authMode?: 'signin' | 'signup',
    prefilledId?: string,
    preserveUrl = false
  ) => {
    const targetMode = authMode || (getDeviceRegisteredUser().hasRegistered ? 'signin' : 'signup');
    setAuthModalMode(targetMode);
    setAuthPrefilledIdentifier(prefilledId || '');
    setShowAuthModal(true);
    if (!preserveUrl) {
      syncBrowserUrl(mode || AppMode.DASHBOARD, { modal: targetMode });
    }
  };
  const closeAuthModal = () => {
    setShowAuthModal(false);
    syncBrowserUrl(mode || AppMode.DASHBOARD, {
      sessionId: currentHistoryId,
      shareId: publicShareId,
      isAuthenticated: Boolean(user),
    });
  };

  const [showPremiumModal, setShowPremiumModal] = useState(initialRoute.isPremiumModalOpen);
  const openPremiumModal = () => {
    setShowPremiumModal(true);
    syncBrowserUrl(mode || AppMode.DASHBOARD, { modal: 'premium', isAuthenticated: Boolean(user) });
  };
  const closePremiumModal = () => {
    setShowPremiumModal(false);
    syncBrowserUrl(mode || AppMode.DASHBOARD, { isAuthenticated: Boolean(user) });
  };
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [showCompletionReminder, setShowCompletionReminder] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [loggedInDevices, setLoggedInDevices] = useState<DeviceSession[]>([]);
  const [showDevicesModal, setShowDevicesModal] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const isLoggingOutRef = useRef<boolean>(false);
  const unsubProfileSnapshotRef = useRef<(() => void) | null>(null);
  const membershipPersistedUidRef = useRef<Set<string>>(new Set());
  const lastRemoteSettingsSigRef = useRef<string>("");
  const userDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    if (showUserDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showUserDropdown]);

  const [isTwoStepVerified, setIsTwoStepVerified] = useState<boolean>(true);
  const [isPinSessionUnlocked, setIsPinSessionUnlocked] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<any>('account');
  const [settingsOpenPinTab, setSettingsOpenPinTab] = useState<'twostep' | 'pin' | undefined>(undefined);
  const [dismissed2faReminder, setDismissed2faReminder] = useState<boolean>(false);
  const [isDeepWorkActive, setIsDeepWorkActive] = useState<boolean>(false);
  const [hasSeenTutorial, setHasSeenTutorial] = useState(() => {
    try {
      return localStorage.getItem("hasSeenTutorial") === "true";
    } catch {
      return false;
    }
  });

  const navigateToPrivacySettings = (openTwoStepModal = false) => {
    setSettingsInitialTab('privacy');
    setSettingsOpenPinTab(openTwoStepModal ? 'twostep' : undefined);
    setMode(AppMode.SETTINGS);
  };

  // App State - Shared ID resolution (from route or query params)
  const [publicShareId, setPublicShareId] = useState<string | null>(() => {
    return initialRoute.publicShareId;
  });

  const [activeGroupSlug, setActiveGroupSlug] = useState<string | null>(() => {
    return initialRoute.groupSlug;
  });

  const [shareSuccessModal, setShareSuccessModal] = useState<{
    isOpen: boolean;
    shareId: string;
    title: string;
    type: string;
    customUrl?: string;
  } | null>(null);

  const [quizNotFoundError, setQuizNotFoundError] = useState(false);
  const [incomingFriendRequestsCount, setIncomingFriendRequestsCount] = useState(0);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setIncomingFriendRequestsCount(0);
      return;
    }
    const unsub = subscribeToUserFriendships(uid, (friendships) => {
      const pendingCount = (friendships || []).filter(
        (f) => f.status === "pending" && f.requestedBy && f.requestedBy !== uid
      ).length;
      setIncomingFriendRequestsCount(pendingCount);
    });
    return () => unsub();
  }, [user?.uid]);

  const [mode, setMode] = useState<AppMode>(() => {
    try {
      if (initialRoute.mode) return initialRoute.mode;
      return (localStorage.getItem('sjtutor_autosave_mode') as AppMode) || AppMode.DASHBOARD;
    } catch {
      return AppMode.DASHBOARD;
    }
  });

  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(() => {
    if (initialRoute.sessionId) return initialRoute.sessionId;
    return null;
  });
  const [tutorResetNonce, setTutorResetNonce] = useState(0);
  const [pendingUrlSessionId, setPendingUrlSessionId] = useState<string | null>(
    () => initialRoute.sessionId || null,
  );
  const [publicTutorSession, setPublicTutorSession] = useState<PublicTutorSessionData | null>(null);
  const [isLoadingPublicTutor, setIsLoadingPublicTutor] = useState<boolean>(
    () => Boolean(initialRoute.mode === AppMode.TUTOR && initialRoute.sessionId),
  );

  useEffect(() => {
    if (user) {
      try {
        localStorage.setItem('sjtutor_autosave_mode', mode);
      } catch (e) {
        console.warn("Could not save mode", e);
      }
    }

    // Keep browser address bar and document title in sync for every feature
    // Never overwrite URL while processing a Firebase passwordless email sign-in link
    if (
      !authLoading &&
      !showAuthModal &&
      !showPremiumModal &&
      !isProcessingEmailLink &&
      !emailLinkConfirmModal &&
      !pendingEmailLinkOnboarding &&
      !getCapturedEmailLinkHref()
    ) {
      syncBrowserUrl(mode, {
        shareId: publicShareId,
        sessionId: currentHistoryId,
        groupSlug: mode === AppMode.GROUPS ? activeGroupSlug : null,
        isAuthenticated: Boolean(user),
      });
    }
  }, [
    mode,
    user,
    authLoading,
    currentHistoryId,
    showAuthModal,
    showPremiumModal,
    publicShareId,
    activeGroupSlug,
    isProcessingEmailLink,
    emailLinkConfirmModal,
    pendingEmailLinkOnboarding,
  ]);

  // Route & Hash Popstate Listener for full browser back/forward history navigation
  useEffect(() => {
    const handleNavigationChange = () => {
      const route = parseCurrentRoute();
      setMode(route.mode);
      if (route.groupSlug) {
        setActiveGroupSlug(route.groupSlug);
      }
      if (route.isAuthModalOpen) {
        setShowAuthModal(true);
        setAuthModalMode(route.authModalMode);
      } else {
        setShowAuthModal(false);
      }
      setShowPremiumModal(route.isPremiumModalOpen);
      if (route.publicShareId) {
        setPublicShareId(route.publicShareId);
      }
      if (route.sessionId) {
        setCurrentHistoryId(route.sessionId);
        setPendingUrlSessionId(route.sessionId);
      } else if (
        route.mode !== AppMode.TUTOR &&
        route.mode !== AppMode.QUIZ &&
        route.mode !== AppMode.SUMMARY &&
        route.mode !== AppMode.HOMEWORK
      ) {
        setCurrentHistoryId(null);
      }
      document.title = route.title;
    };

    window.addEventListener('popstate', handleNavigationChange);
    window.addEventListener('hashchange', handleNavigationChange);
    return () => {
      window.removeEventListener('popstate', handleNavigationChange);
      window.removeEventListener('hashchange', handleNavigationChange);
    };
  }, []);

  // Initialize form data with auto-saved local copies while always keeping Settings language as initial default
  const [formData, setFormData] = useState<StudyRequestData>(() => {
    const settings = SettingsService.getSettings();
    try {
      const saved = localStorage.getItem('sjtutor_autosave_form_data');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...INITIAL_FORM_DATA,
          ...parsed,
          language: settings.learning.language || parsed.language || INITIAL_FORM_DATA.language,
        };
      }
    } catch (e) {
      console.warn("Could not load autosaved form data", e);
    }
    return {
      ...INITIAL_FORM_DATA,
      language: settings.learning.language || INITIAL_FORM_DATA.language,
    };
  });

  // Auto-save form data to localStorage as the user types
  useEffect(() => {
    try {
      localStorage.setItem('sjtutor_autosave_form_data', JSON.stringify(formData));
    } catch (e) {
      console.warn("Could not autosave form data", e);
    }
  }, [formData]);

  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      return false;
    }
    try {
      const saved = localStorage.getItem('sjtutor_sidebar_open');
      if (saved !== null) {
        return saved === 'true';
      }
    } catch (e) {
      console.warn("Could not read sidebar open state", e);
    }
    return true;
  });
  const sidebarNavRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const isExpanded = isSidebarOpen || (isDesktopViewport && isSidebarHovered);

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktopViewport(desktop);
      if (!desktop) {
        setIsSidebarOpen(false);
        setIsSidebarHovered(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!isDesktopViewport) {
      if (isSidebarOpen && sidebarNavRef.current) {
        sidebarNavRef.current.scrollTop = 0;
      }
      return;
    }
    try {
      localStorage.setItem('sjtutor_sidebar_open', String(isSidebarOpen));
    } catch (e) {
      console.warn("Could not write sidebar open state", e);
    }
  }, [isSidebarOpen, isDesktopViewport]);
  const [showSplash, setShowSplash] = useState(() => {
    if (initialRoute.isAuthModalOpen || getCapturedEmailLinkHref()) return false;
    try {
      return sessionStorage.getItem("sjtutor_splash_seen") !== "true";
    } catch {
      return false;
    }
  });
  const [historySearchQuery, setHistorySearchQuery] = useState("");

  // Profile State
  const initialProfileState: UserProfile = {
    displayName: "",
    phoneNumber: "",
    institution: "",
    grade: "",
    board: "",
    state: "",
    district: "",
    bio: "",
    photoURL: "",
    learningGoal: "",
    learningStyle: "Visual",
    credits: 100,
    planType: "Free",
    dob: "",
    registrationNumber: "",
    streak: 0,
    securityPin: "",
    securityPinLength: 4,
    pinLockEnabled: false,
    twoFactorEnabled: false,
    twoFactorPassword: "",
    securityQuestion: "",
    securityAnswer: "",
    biometricsEnabled: false,
  };
  const [userProfile, setUserProfile] =
    useState<UserProfile>(initialProfileState);

  const [gamificationSettingsTick, setGamificationSettingsTick] = useState(0);

  useEffect(() => {
    const handleSettingsChangedForGamification = () => {
      setGamificationSettingsTick((t) => t + 1);
    };
    window.addEventListener("settings-changed", handleSettingsChangedForGamification);
    return () =>
      window.removeEventListener("settings-changed", handleSettingsChangedForGamification);
  }, []);

  // Keep centralized Gamification Engine synchronized with the active student's class, board & identity
  const syncedDirectoryUidsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void gamificationSettingsTick;
    if (!user?.uid) {
      clearStudentIdentity();
      return;
    }
    const savedSettingsGrade = (SettingsService.getSettings().learning.grade || "").trim();
    const profileSettingsGrade = (userProfile.userSettings?.learning?.grade || "").trim();
    const profileGrade = (userProfile.grade || "").trim();
    const cleanGrade = (val: string) => (val && val.toLowerCase() !== "none" ? val : "");
    const resolvedGrade =
      cleanGrade(savedSettingsGrade) ||
      cleanGrade(profileSettingsGrade) ||
      cleanGrade(profileGrade) ||
      cleanGrade(formData.gradeClass || "") ||
      "Class 10";

    syncStudentIdentity({
      uid: user.uid,
      displayName:
        userProfile.displayName ||
        userProfile.fullName ||
        user.displayName ||
        undefined,
      grade: resolvedGrade,
      board: userProfile.board || formData.board || "CBSE",
    });
  }, [
    user?.uid,
    user?.displayName,
    userProfile.displayName,
    userProfile.fullName,
    userProfile.grade,
    userProfile.userSettings?.learning?.grade,
    userProfile.board,
    formData.gradeClass,
    formData.board,
    gamificationSettingsTick,
    syncStudentIdentity,
    clearStudentIdentity,
  ]);

  // Guarantee every authenticated user has a discoverable users/{uid} directory doc in Firestore
  useEffect(() => {
    const uid = user?.uid;
    if (!uid || uid === "guest") return;
    const email = String(user?.email || userProfile.email || auth.currentUser?.email || "").trim().toLowerCase();
    const displayName = String(
      userProfile.displayName || userProfile.name || user?.displayName || auth.currentUser?.displayName || ""
    ).trim();
    const sjTutorId = String(userProfile.sjTutorId || userProfile.registrationNumber || "").trim();
    const syncKey = `${uid}|${email}|${displayName}|${sjTutorId}`;
    if (syncedDirectoryUidsRef.current.has(syncKey)) return;
    if (!email && !displayName && !sjTutorId) return;

    syncedDirectoryUidsRef.current.add(syncKey);
    void ensureUserDirectoryDoc(uid, {
      uid,
      email,
      displayName: displayName || (email ? email.split("@")[0] : "Student"),
      photoURL: userProfile.photoURL || user?.photoURL || auth.currentUser?.photoURL || "",
      sjTutorId,
      registrationNumber: userProfile.registrationNumber || sjTutorId,
      grade: userProfile.grade || formData.gradeClass || undefined,
      board: userProfile.board || formData.board || undefined,
      institution: userProfile.institution || undefined,
      planType: userProfile.planType || undefined,
      credits: typeof userProfile.credits === "number" ? userProfile.credits : undefined,
      isGoogleFreeYear: (userProfile as any).isGoogleFreeYear || undefined,
    }).then((ok) => {
      if (!ok) {
        syncedDirectoryUidsRef.current.delete(syncKey);
      }
    });
  }, [
    user?.uid,
    user?.email,
    user?.displayName,
    user?.photoURL,
    userProfile.email,
    userProfile.displayName,
    userProfile.name,
    userProfile.photoURL,
    userProfile.sjTutorId,
    userProfile.registrationNumber,
    userProfile.grade,
    userProfile.board,
    userProfile.institution,
    userProfile.planType,
    userProfile.credits,
    formData.gradeClass,
    formData.board,
  ]);

  // Original clean daily streak tracker with 24-hour claim rule
  const recordDailyActivity = async () => {
    try {
      const now = Date.now();
      const today = new Date().toISOString().split("T")[0];
      const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

      // STRICT 24-HOUR CLAIM REQUIREMENT:
      // Only increase streak when 24 hours have completed and the student completes a study activity!
      let canClaim = true;
      if (typeof userProfile.lastStudyTimestamp === "number" && userProfile.lastStudyTimestamp > 0) {
        canClaim = now - userProfile.lastStudyTimestamp >= TWENTY_FOUR_HOURS_MS;
      } else if (userProfile.lastStudyDate) {
        canClaim = userProfile.lastStudyDate !== today;
      }

      const currentStreakVal = typeof userProfile.streak === "number"
        ? userProfile.streak
        : (typeof userProfile.currentStreak === "number" ? userProfile.currentStreak : 0);

      const history = Array.isArray(userProfile.streakHistory) ? [...userProfile.streakHistory] : [];
      if (!history.includes(today)) {
        history.push(today);
      }

      if (!canClaim) {
        // Within the active 24-hour cycle: record study activity history without incrementing streak
        const updatedActivityOnly: Partial<UserProfile> = {
          streakHistory: history,
          lastActivityDate: today,
        };
        setUserProfile((prev) => ({
          ...prev,
          ...updatedActivityOnly,
        }));
        if (user?.uid) {
          saveProfileToFirestore(user.uid, updatedActivityOnly).catch(() => {});
        }
        return;
      }

      // 24 hours completed! Increment streak and record timestamp
      const newStreak = currentStreakVal + 1;
      const highestStreak = Math.max(userProfile.highestStreak || 0, newStreak);

      const updatedStreakData: Partial<UserProfile> = {
        streak: newStreak,
        currentStreak: newStreak,
        highestStreak,
        lastStudyDate: today,
        lastActivityDate: today,
        lastStudyTimestamp: now,
        streakHistory: history,
      };

      setUserProfile((prev) => ({
        ...prev,
        ...updatedStreakData,
      }));

      if (user?.uid) {
        try {
          const cached = localStorage.getItem(`profile_${user.uid}`);
          const parsed = cached ? JSON.parse(cached) : {};
          localStorage.setItem(`profile_${user.uid}`, JSON.stringify({
            ...parsed,
            ...updatedStreakData,
          }));
        } catch {
          // ignore cache error
        }
        await saveProfileToFirestore(user.uid, updatedStreakData);
      }
    } catch (e) {
      console.warn("Error updating daily streak:", e);
    }
  };

  // History State
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoadedUid, setHistoryLoadedUid] = useState<string>("none");
  const [dashboardView, setDashboardView] = useState<AppMode | "OVERVIEW">(
    "OVERVIEW",
  );
  const [sharedContent, setSharedContent] = useState<any | null>(null);
  const [isViewingShared, setIsViewingShared] = useState(false);
  const [isAddedSharedContent, setIsAddedSharedContent] = useState(false);

  // Hydrate direct session URLs (/quiz/<firestoreId>, /summary/<firestoreId>, /homework/<firestoreId>, /tutor/<firestoreId>)
  useEffect(() => {
    if (!pendingUrlSessionId || authLoading) return;

    let cancelled = false;
    const resolveSessionFromUrl = async () => {
      const targetId = pendingUrlSessionId;
      if (mode === AppMode.TUTOR) {
        setIsLoadingPublicTutor(true);
      }

      // 1. Check already loaded local history (when signed in)
      if (user) {
        const localMatch = history.find((h) => h.id === targetId);
        if (localMatch) {
          if (!cancelled) {
            loadHistoryItem(localMatch);
            setPublicTutorSession(null);
            setIsLoadingPublicTutor(false);
            setPendingUrlSessionId(null);
          }
          return;
        }

        // 2. Fetch directly from Firestore users/{uid}/history/{targetId}
        try {
          const fetched = await getHistoryItemByIdFromFirestore(user.uid, targetId);
          if (!cancelled && fetched) {
            setHistory((prev) => [fetched, ...prev.filter((h) => h.id !== fetched.id)]);
            loadHistoryItem(fetched);
            setPublicTutorSession(null);
            setIsLoadingPublicTutor(false);
            setPendingUrlSessionId(null);
            return;
          }
        } catch (err) {
          console.warn("Could not fetch session by Firestore ID:", err);
        }
      }

      // 3. Public no-login lookup for /tutor/<firestoreId> from sharedContent/{targetId}
      if (!cancelled && mode === AppMode.TUTOR) {
        try {
          const publicTutor = await getPublicTutorSession(targetId);
          if (!cancelled) {
            setPublicTutorSession(publicTutor);
            if (publicTutor) {
              setCurrentHistoryId(publicTutor.id);
            }
            setIsLoadingPublicTutor(false);
            setPendingUrlSessionId(null);
            return;
          }
        } catch (err) {
          console.warn("Could not load public tutor session:", err);
        }
      }

      // 4. Fallback for legacy public share links such as /quiz/<shareId>
      if (!cancelled && mode !== AppMode.TUTOR) {
        try {
          const shared = await getSharedContent(targetId);
          if (!cancelled && shared) {
            setPublicShareId(targetId);
            setMode(AppMode.SHARED_CONTENT);
          }
        } catch {
          // Not a public share link either
        }
      }

      if (!cancelled) {
        setIsLoadingPublicTutor(false);
        setPendingUrlSessionId(null);
      }
    };

    resolveSessionFromUrl();
    return () => {
      cancelled = true;
    };
  }, [pendingUrlSessionId, authLoading, user?.uid, historyLoadedUid, mode]);

  // Always start views (including Recent Quizzes / History views) at the top
  useEffect(() => {
    const resetScrollToTop = () => {
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
      }
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };
    resetScrollToTop();
    const rafId = window.requestAnimationFrame(resetScrollToTop);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode, dashboardView, currentHistoryId]);

  // Content States
  const [summaryContent, setSummaryContent] = useState(() => {
    try {
      return localStorage.getItem('sjtutor_autosave_summary') || "";
    } catch { return ""; }
  });
  const [homeworkContent, setHomeworkContent] = useState(() => {
    try {
      return localStorage.getItem('sjtutor_autosave_homework') || "";
    } catch { return ""; }
  });
  const [homeworkFiles, setHomeworkFiles] = useState<HomeworkFile[]>([]);
  const [quizData, setQuizData] = useState<QuizQuestion[] | null>(() => {
    try {
      const saved = localStorage.getItem('sjtutor_autosave_quiz');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
      if (!list || list.length === 0) return null;
      const valid = list.filter(
        (q: any) =>
          q &&
          typeof q.question === 'string' &&
          q.question.trim().length > 0 &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          Number.isInteger(q.correctAnswerIndex) &&
          q.correctAnswerIndex >= 0 &&
          q.correctAnswerIndex < q.options.length
      );
      return valid.length > 0 ? valid : null;
    } catch { return null; }
  });
  const [existingQuizScore, setExistingQuizScore] = useState<
    number | undefined
  >(() => {
    try {
      const saved = localStorage.getItem('sjtutor_autosave_quiz_score');
      return saved ? parseInt(saved) : undefined;
    } catch { return undefined; }
  });
  const [activeDailyTaskId, setActiveDailyTaskId] = useState<string | null>(null);

  // Save active outputs to localStorage with quota protection
  useEffect(() => {
    safeLocalStorageSet('sjtutor_autosave_summary', summaryContent);
    safeLocalStorageSet('sjtutor_autosave_homework', homeworkContent);
    if (quizData) {
      safeLocalStorageSet('sjtutor_autosave_quiz', JSON.stringify(quizData));
    } else {
      try { localStorage.removeItem('sjtutor_autosave_quiz'); } catch { /* ignore */ }
    }
    if (existingQuizScore !== undefined) {
      safeLocalStorageSet('sjtutor_autosave_quiz_score', existingQuizScore.toString());
    } else {
      try { localStorage.removeItem('sjtutor_autosave_quiz_score'); } catch { /* ignore */ }
    }
  }, [summaryContent, homeworkContent, quizData, existingQuizScore]);

  // Loading States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);

  useEffect(() => {
    // Basic detection for India
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (
      tz.includes("Kolkata") ||
      tz.includes("Calcutta") ||
      tz.includes("India")
    ) {
      setDetectedCountry("IN");
    }
  }, []);

  // Dynamic SEO & Metadata Synchronization
  useEffect(() => {
    if (publicShareId && sharedContent) {
      SEOService.updateSEO({
        title: `${sharedContent.title || 'Shared Practice Quiz'} | SJ Tutor AI`,
        description: sharedContent.description || `Study, test, and practice ${sharedContent.title || 'interactive learning challenges'} on SJ Tutor AI.`,
        canonicalPath: sharedContent.customUrl || `/share/${publicShareId}`,
        ogType: 'article',
      });
      return;
    }

    if (!user && mode === AppMode.DASHBOARD) {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#about') {
        SEOService.updateSEO(SEOService.getPresetForRoute('/about'));
      } else if (hash === '#how' || hash === '#features') {
        SEOService.updateSEO(SEOService.getPresetForRoute('/features'));
      } else if (hash === '#contact') {
        SEOService.updateSEO(SEOService.getPresetForRoute('/contact'));
      } else {
        SEOService.updateSEO(SEOService.getPresetForRoute('/'));
      }
      return;
    }

    switch (mode) {
      case AppMode.PRIVACY:
        SEOService.updateSEO(SEOService.getPresetForRoute('/privacy'));
        break;
      case AppMode.TERMS:
        SEOService.updateSEO(SEOService.getPresetForRoute('/terms'));
        break;
      case AppMode.ABOUT:
        SEOService.updateSEO(SEOService.getPresetForRoute('/about'));
        break;
      case AppMode.TUTOR:
        SEOService.updateSEO(SEOService.getPresetForRoute('/tutor'));
        break;
      case AppMode.QUIZ:
        SEOService.updateSEO(SEOService.getPresetForRoute('/quiz'));
        break;
      case AppMode.SUMMARY:
        SEOService.updateSEO(SEOService.getPresetForRoute('/summary'));
        break;
      case AppMode.HOMEWORK:
        SEOService.updateSEO(SEOService.getPresetForRoute('/homework'));
        break;
      case AppMode.NOTES:
        SEOService.updateSEO(SEOService.getPresetForRoute('/notes'));
        break;
      case AppMode.TIMER:
        SEOService.updateSEO(SEOService.getPresetForRoute('/timer'));
        break;
      case AppMode.GROUPS:
        SEOService.updateSEO(SEOService.getPresetForRoute('/groups'));
        break;
      case AppMode.FRIENDS:
        SEOService.updateSEO({
          title: 'Friends & Direct Chat | SJ Tutor AI',
          description: 'Find fellow students, send and accept friend requests, and chat 1-on-1 in SJ Tutor AI.',
          canonicalPath: '/friends',
          noindex: true,
        });
        break;
      case AppMode.PROFILE:
        SEOService.updateSEO({
          title: 'Student Profile & Goals | SJ Tutor AI',
          description: 'View your student profile, academic grades, badges, and learning goals in SJ Tutor AI.',
          canonicalPath: '/profile',
          noindex: true,
        });
        break;
      case AppMode.REWARDS:
        SEOService.updateSEO({
          title: 'SJ Rewards Store | SJ Tutor AI',
          description: 'Earn SJ Coins through learning and redeem exclusive avatars, themes, badges, dashboard perks, and Double XP boosters.',
          canonicalPath: '/rewards',
          noindex: true,
        });
        break;
      case AppMode.PLUGIN:
        SEOService.updateSEO({
          title: 'AI Plugin & MCP Integration | SJ Tutor AI',
          description: 'Connect SJ Tutor AI as a plugin in ChatGPT (Custom GPT Actions), Claude, Cursor, Windsurf (MCP), and Gemini.',
          canonicalPath: '/plugin',
        });
        break;
      case AppMode.ID_CARD:
        SEOService.updateSEO({
          title: 'Digital Student ID Card | SJ Tutor AI',
          description: 'Access and export your verified digital student ID card with SJ Tutor AI.',
          canonicalPath: '/id-card',
          noindex: true,
        });
        break;
      case AppMode.SETTINGS:
        SEOService.updateSEO({
          title: 'Settings & Preferences | SJ Tutor AI',
          description: 'Manage your AI Tutor preferences, language, appearance, notifications, and study configurations.',
          canonicalPath: '/settings',
          noindex: true,
        });
        break;
      case AppMode.NOTIFICATIONS:
        SEOService.updateSEO({
          title: 'Notifications & Alerts | SJ Tutor AI',
          description: 'View study group invites, streak updates, and practice alerts.',
          canonicalPath: '/notifications',
          noindex: true,
        });
        break;
      case AppMode.DASHBOARD:
      default:
        SEOService.updateSEO(SEOService.getPresetForRoute(user ? '/dashboard' : '/'));
        break;
    }
  }, [mode, user, publicShareId, sharedContent]);

  // Helper for navigation with form pre-fill
  const navigateToMode = (newMode: AppMode) => {
    setMode(newMode);
    setDashboardView("OVERVIEW");
    setSummaryContent("");
    setHomeworkContent("");
    setHomeworkFiles([]);
    setQuizData(null);
    setExistingQuizScore(undefined);
    if (newMode === AppMode.TUTOR) {
      try {
        localStorage.removeItem("sjtutor_active_chat_state");
      } catch {
        // ignore storage errors
      }
      // Keep new AI Tutor chat on clean /tutor until the user types a message and the AI answers
      setCurrentHistoryId(null);
      setPublicTutorSession(null);
      setTutorResetNonce((n) => n + 1);
    } else {
      setCurrentHistoryId(null);
    }
    setError(null);

    // Sync browser URL to clean feature route (e.g. /tutor)
    syncBrowserUrl(newMode, {
      sessionId: null,
      isAuthenticated: Boolean(user),
    });

    // Reset form with Settings defaults (falling back to profile defaults)
    const settings = SettingsService.getSettings();
    const preferredGrade = (settings.learning.grade || "").trim();
    const effectiveGrade =
      preferredGrade && preferredGrade.toLowerCase() !== "none"
        ? preferredGrade
        : userProfile.grade || INITIAL_FORM_DATA.gradeClass;
    setFormData({
      ...INITIAL_FORM_DATA,
      language: settings.learning.language || INITIAL_FORM_DATA.language,
      gradeClass: effectiveGrade,
      board: userProfile.board || INITIAL_FORM_DATA.board || "",
    });
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in form input, textarea, or contentEditable
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      ) {
        return;
      }

      const isMod = e.ctrlKey || e.metaKey;

      if (isMod) {
        const key = e.key.toLowerCase();

        if (e.shiftKey && key === 'a') {
          e.preventDefault();
          setShowAboutModal(true);
          triggerToast('About SJ Tutor AI', 'Opened Creators & Innovators showcase modal.', 'Important Alerts');
          return;
        }

        switch (key) {
          case 's':
            e.preventDefault();
            navigateToMode(AppMode.SUMMARY);
            triggerToast('Instant Summary Mode', 'Navigated via Ctrl+S shortcut.', 'Important Alerts');
            break;
          case 'q':
            e.preventDefault();
            navigateToMode(AppMode.QUIZ);
            triggerToast('Quiz Creator Mode', 'Navigated via Ctrl+Q shortcut.', 'Quiz Updates');
            break;
          case 'h':
            e.preventDefault();
            navigateToMode(AppMode.HOMEWORK);
            triggerToast('Homework Solver Mode', 'Navigated via Ctrl+H shortcut.', 'Important Alerts');
            break;
          case 't':
            e.preventDefault();
            navigateToMode(AppMode.TUTOR);
            triggerToast('AI Tutor Sessions Mode', 'Navigated via Ctrl+T shortcut.', 'Important Alerts');
            break;
          case 'g':
            e.preventDefault();
            navigateToMode(AppMode.GROUPS);
            triggerToast('Study Groups Mode', 'Navigated via Ctrl+G shortcut.', 'Important Alerts');
            break;
          case 'n':
            e.preventDefault();
            navigateToMode(AppMode.NOTES);
            triggerToast('Notes & Schedule Mode', 'Navigated via Ctrl+N shortcut.', 'Important Alerts');
            break;
          case 'd':
            e.preventDefault();
            setMode(AppMode.DASHBOARD);
            setDashboardView('OVERVIEW');
            triggerToast('Dashboard Overview', 'Returned to Dashboard via Ctrl+D shortcut.', 'Important Alerts');
            break;
          case 'k':
            e.preventDefault();
            setShowShortcutsModal(prev => !prev);
            break;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Notification Timer Ref
  const lastNotificationCheck = useRef(Date.now());

  // Notification Service
  useEffect(() => {
    const isInsideIframe = typeof window !== 'undefined' && window.self !== window.top;
    
    // Request permission only if top-level window and supported
    if (!isInsideIframe && typeof window !== 'undefined' && "Notification" in window && Notification.permission === "default") {
      try {
        const p = Notification.requestPermission();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      } catch {
        // Suppress errors if permission requests are blocked
      }
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const lastCheck = lastNotificationCheck.current;
      const key = user ? `reminders_${user.uid}` : "reminders_guest";

      try {
        const storedReminders = localStorage.getItem(key);
        if (storedReminders) {
          const items = JSON.parse(storedReminders);

          items.forEach((item: any) => {
            if (!item.completed && item.dueTime) {
              const dueTime = new Date(item.dueTime).getTime();
              // Check if the due time fell within the last check interval window
              if (dueTime > lastCheck && dueTime <= now) {
                if (typeof window !== 'undefined' && "Notification" in window && Notification.permission === "granted") {
                  try {
                    new Notification("SJ Tutor AI Reminder", {
                      body: item.task,
                      icon: SJTUTOR_AVATAR,
                    });
                  } catch {
                    // Ignore notification construction errors in restricted sandboxes
                  }
                }
              }
            }
          });
        }
      } catch (e) {
        console.warn("Error checking reminders", e);
      }

      lastNotificationCheck.current = now;
    }, 10000); // Check every 10 seconds

    return () => clearInterval(interval);
  }, [user]);

  // Notified call IDs tracker to prevent duplicate system notification triggers
  const alertedIncomingCallIdRef = useRef<string | null>(null);

  // Subscribe to real-time incoming 1-on-1 calls for current user
  useEffect(() => {
    if (!user || !user.uid) {
      if (alertedIncomingCallIdRef.current) {
        NotificationService.dismissCallNotification(alertedIncomingCallIdRef.current);
      }
      setIncomingDirectCall(null);
      alertedIncomingCallIdRef.current = null;
      return;
    }

    const unsub = subscribeToIncomingCalls(user.uid, (call) => {
      // If ringing incoming call directed to this receiver and user is not in an active direct call
      if (call && call.callerId !== user.uid && call.receiverId === user.uid && (!activeDirectCall || activeDirectCall.id === call.id)) {
        setIncomingDirectCall(call);

        // Deliver native device system notification & vibration on call arrival (Incoming only)
        if (call.id !== alertedIncomingCallIdRef.current) {
          alertedIncomingCallIdRef.current = call.id;

          // Dispatch native phone/WhatsApp style notification with Accept & Decline buttons
          NotificationService.showIncomingCallNotification(call, user.uid);

          if ("vibrate" in navigator) {
            try {
              navigator.vibrate([500, 250, 500, 250, 500, 250, 1000]);
            } catch (err) {
              console.warn("Vibration notice:", err);
            }
          }
        }
      } else {
        if (alertedIncomingCallIdRef.current) {
          NotificationService.dismissCallNotification(alertedIncomingCallIdRef.current);
        }
        setIncomingDirectCall(null);
        alertedIncomingCallIdRef.current = null;
      }
    });

    return () => unsub();
  }, [user?.uid, activeDirectCall]);

  // Handle incoming call actions from Service Worker buttons or deep link URLs
  useEffect(() => {
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (!event.data) return;

      if (event.data.type === "ACCEPT_CALL_ACTION" && event.data.callId) {
        const targetCallId = event.data.callId;
        if (incomingDirectCall && incomingDirectCall.id === targetCallId) {
          setActiveDirectCall(incomingDirectCall);
          setIncomingDirectCall(null);
          NotificationService.dismissCallNotification(targetCallId);
        }
      } else if (event.data.type === "DECLINE_CALL_ACTION" && event.data.callId) {
        const targetCallId = event.data.callId;
        declineDirectCall(targetCallId);
        if (incomingDirectCall?.id === targetCallId) {
          setIncomingDirectCall(null);
        }
        NotificationService.dismissCallNotification(targetCallId);
      }
    };

    if ("serviceWorker" in navigator && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }

    // Check URL parameters for call actions (e.g., when launched by clicking an accept/decline action)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const action = urlParams.get("action");
      const callId = urlParams.get("callId");

      if (action === "accept_call" && callId) {
        if (incomingDirectCall && incomingDirectCall.id === callId) {
          setActiveDirectCall(incomingDirectCall);
          setIncomingDirectCall(null);
          NotificationService.dismissCallNotification(callId);
        } else {
          // Cold-start fallback: Fetch directly from Firestore doc
          getDoc(doc(db, "calls", callId)).then((callSnap) => {
            if (callSnap.exists()) {
              const data = callSnap.data() as DirectCall;
              if (data.status === "ringing" || data.status === "connected") {
                setActiveDirectCall(data);
                setIncomingDirectCall(null);
                NotificationService.dismissCallNotification(callId);
              }
            }
          }).catch((err) => {
            console.warn("Failed to load cold-start call doc:", err);
          });
        }
        // Clean URL search query
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (action === "decline_call" && callId) {
        declineDirectCall(callId);
        NotificationService.dismissCallNotification(callId);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch (e) {
      console.warn("Error processing call query parameter:", e);
    }

    return () => {
      if ("serviceWorker" in navigator && navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
    };
  }, [incomingDirectCall]);

  // Check for shared content on load
  useEffect(() => {
    const shareId = publicShareId;

    if (shareId) {
      const fetchShared = async () => {
        setAuthLoading(true);
        setIsAddedSharedContent(false);
        try {
          // 1. Try loading directly from Firestore first (primary ground truth)
          console.log("[SHARE AUDIT] Fetching shared content with ID:", shareId);
          let item = await getSharedContent(shareId);
          console.log("[SHARE AUDIT] Firestore fetch status:", item ? "Success" : "Not found in Firestore, attempting API fallback");
          
          // 2. Fallback to localStorage / sessionStorage cache
          if (!item) {
            try {
              const localCached = localStorage.getItem(`sjtutor_shared_${shareId}`) || sessionStorage.getItem(`sjtutor_shared_${shareId}`);
              if (localCached) {
                item = JSON.parse(localCached);
                console.log("[SHARE AUDIT] Loaded from local browser cache:", item);
              }
            } catch (localErr) {
              console.warn("[SHARE AUDIT] Error reading local share cache:", localErr);
            }
          }

          // 3. Fallback to server API if not found in Firestore or local storage
          if (!item) {
            try {
              console.log("[SHARE AUDIT] Calling API route fallback /api/auth/share/" + shareId);
              const response = await fetch(`/api/auth/share/${shareId}`);
              const rawText = await response.text();
              const data = rawText && rawText.trim() ? JSON.parse(rawText) : {};
              if (response.ok && data.success) {
                item = data.data;
                console.log("[SHARE AUDIT] API route fallback Success:", item);
              } else {
                console.warn("[SHARE AUDIT] API route fallback returned failure:", data);
              }
            } catch (apiErr) {
              console.error("[SHARE AUDIT] Shared API route fallback failed:", apiErr);
            }
          }

          if (item) {
            setSharedContent(item);
            setIsViewingShared(true);

            // Load the content into the view
            if (item.type === AppMode.SUMMARY || item.type === "Summary") {
              setSummaryContent(item.content);
              setMode(AppMode.SUMMARY);
            } else if (item.type === AppMode.ESSAY || item.type === "Essay" || item.type === AppMode.HOMEWORK || item.type === "Homework Solution" || item.type === "Homework Solver") {
              setHomeworkContent(item.content);
              setMode(AppMode.HOMEWORK);
            } else if (item.type === AppMode.QUIZ || item.type === "Interactive Quiz" || item.type === "Quiz Creator") {
              const rawSharedQuiz = Array.isArray(item.content)
                ? item.content
                : Array.isArray(item.content?.questions)
                ? item.content.questions
                : [];
              setQuizData(rawSharedQuiz.length > 0 ? rawSharedQuiz : null);
              setMode(AppMode.QUIZ);
            }
            // Update form data for context
            setFormData((prev) => ({
              ...prev,
              chapterName: item.title,
              subject: item.subtitle?.split(" • ")[1] || "",
              gradeClass: item.subtitle?.split(" • ")[0] || "",
            }));
          } else {
            console.error("Shared content not found or expired in database.");
            if (shareId.startsWith("quiz_")) {
              const parts = shareId.split("_");
              if (parts.length >= 3) {
                const cls = parts[1].replace(/-/g, " ");
                const sub = parts[2].replace(/-/g, " ");
                const chp = parts.slice(3).join(" ").replace(/-/g, " ");
                setFormData((prev) => ({
                  ...prev,
                  gradeClass: cls,
                  subject: sub,
                  chapterName: chp || "Practice Quiz",
                }));
                setMode(AppMode.QUIZ);
                triggerToast("Quiz Ready To Generate", `Loaded quiz topic for Class ${cls} (${sub} • ${chp}). Click "Generate Quiz" to begin!`, "Important Alerts");
              } else {
                setQuizNotFoundError(true);
              }
            } else {
              triggerToast("Shared Content Notice", "The requested shared item was not found. Redirected to your learning dashboard.", "Important Alerts");
              setMode(AppMode.DASHBOARD);
            }
          }
        } catch (err) {
          console.error("Failed to fetch shared content", err);
          if (shareId.startsWith("quiz_")) {
            setQuizNotFoundError(true);
          }
        } finally {
          setAuthLoading(false);
          // Clear any path or search parameters to reset URL back to base without refreshing the page
          if (window.location.pathname !== "/" || window.location.search) {
            window.history.replaceState({}, document.title, "/");
          }
        }
      };
      fetchShared();
    }
  }, [publicShareId, setSummaryContent, setHomeworkContent, setQuizData, setMode, setFormData]);

  // Sync formData language & class/grade with settings whenever settings change
  useEffect(() => {
    const syncLearningPrefs = () => {
      const settings = SettingsService.getSettings();
      setFormData((prev) => ({
        ...prev,
        language: settings.learning.language || prev.language,
        gradeClass: settings.learning.grade || prev.gradeClass,
      }));
    };

    syncLearningPrefs();
    window.addEventListener("settings-changed", syncLearningPrefs);
    return () => window.removeEventListener("settings-changed", syncLearningPrefs);
  }, []);

  const handleThemeToggle = () => {
    const settings = SettingsService.getSettings();
    const currentTheme = settings.appearance.theme;
    let nextTheme: "Light" | "Dark" | "System" = "Dark";

    if (currentTheme === "Light" || (currentTheme === "System" && !window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      nextTheme = "Dark";
    } else {
      nextTheme = "Light";
    }

    const now = Date.now();
    const updatedSettings = SettingsService.updateSettings(
      {
        appearance: {
          ...settings.appearance,
          theme: nextTheme,
        },
      },
      { updatedAt: now }
    );
    lastRemoteSettingsSigRef.current = JSON.stringify(updatedSettings);

    setUserProfile((prev) => ({
      ...prev,
      userSettings: updatedSettings,
    }));

    const targetUid = user?.uid || userProfile.uid || userProfile.sjTutorId;
    if (targetUid) {
      saveProfileToFirestore(targetUid, {
        userSettings: updatedSettings,
        settingsUpdatedAt: now,
      } as any).catch((err) => {
        console.warn("Could not persist theme toggle to Firestore:", err);
      });
    }
  };

  // Theme & Personalization Management (persists across reloads & Rewards Store themes)
  const equippedStoreTheme = gamificationProfile?.equippedRewards?.profile_theme || null;
  useEffect(() => {
    const applyTheme = () => {
      const settings = SettingsService.getSettings();
      const theme = settings.appearance.theme;
      const primaryColorName = settings.appearance.primaryColor || "Sapphire";
      const fontFamily = settings.appearance.fontFamily || "Plus Jakarta Sans";
      const animationsEnabled = settings.appearance.animations;

      const root = window.document.documentElement;
      const body = window.document.body;

      const isDark =
        theme === "Dark" ||
        (theme === "System" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (isDark) {
        root.classList.add("dark");
        root.style.colorScheme = "dark";
      } else {
        root.classList.remove("dark");
        root.style.colorScheme = "light";
      }

      if (equippedStoreTheme) {
        root.setAttribute("data-store-theme", equippedStoreTheme);
      } else {
        root.removeAttribute("data-store-theme");
      }

      const palette = THEME_COLORS[primaryColorName] || THEME_COLORS["Sapphire"];
      Object.entries(palette).forEach(([shade, value]) => {
        root.style.setProperty(`--color-primary-${shade}`, value);
      });

      const formattedFont = fontFamily.includes(" ")
        ? `'${fontFamily}'`
        : fontFamily;
      root.style.setProperty("--font-sans", formattedFont);

      if (animationsEnabled) {
        body.classList.remove("reduce-motion");
      } else {
        body.classList.add("reduce-motion");
      }
    };

    applyTheme();
    window.addEventListener("settings-changed", applyTheme);
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (SettingsService.getSettings().appearance.theme === "System")
        applyTheme();
    };
    mediaQuery.addEventListener("change", handleSystemChange);

    return () => {
      window.removeEventListener("settings-changed", applyTheme);
      mediaQuery.removeEventListener("change", handleSystemChange);
    };
  }, [equippedStoreTheme]);

  // Auto-fill grade & language from Settings (fallback to profile) when switching modes or updating Settings
  useEffect(() => {
    const syncFormFromSettings = () => {
      const latest = SettingsService.getSettings();
      const rawSettingsGrade = (latest.learning?.grade || "").trim();
      const effectiveGrade =
        rawSettingsGrade && rawSettingsGrade.toLowerCase() !== "none"
          ? rawSettingsGrade
          : (userProfile.grade || "").trim();
      const effectiveLanguage = (latest.learning?.language || userProfile.language || "").trim();

      if (
        mode === AppMode.SUMMARY ||
        mode === AppMode.QUIZ ||
        mode === AppMode.HOMEWORK
      ) {
        setFormData((prev) => ({
          ...prev,
          ...(effectiveGrade ? { gradeClass: effectiveGrade } : {}),
          ...(effectiveLanguage ? { language: effectiveLanguage } : {}),
        }));
      }
    };

    syncFormFromSettings();
    window.addEventListener("settings-changed", syncFormFromSettings);
    return () => window.removeEventListener("settings-changed", syncFormFromSettings);
  }, [mode, userProfile.grade, userProfile.language]);

  // Passwordless Email Verification & Sign-In Link Processor (no window.prompt)
  const finalizeEmailLinkAuth = async (emailOverride?: string, href?: string) => {
    setShowSplash(false);
    setIsProcessingEmailLink(true);
    setAuthLoading(true);
    try {
      const targetHref = href || getCapturedEmailLinkHref() || window.location.href;
      const res = await completePasswordlessEmailLinkSignIn(emailOverride, targetHref);

      if (res.status === "NEEDS_EMAIL_CONFIRMATION") {
        setShowSplash(false);
        setEmailLinkConfirmModal({
          href: targetHref,
          emailInput: emailOverride || "",
          error: emailOverride ? res.message : undefined,
          loading: false,
        });
        return;
      }

      // Clear captured link & one-time auth query parameters from URL immediately
      clearCapturedEmailLinkHref();
      try {
        window.history.replaceState({}, document.title, "/dashboard");
      } catch {
        // ignore
      }
      setEmailLinkConfirmModal(null);

      if (res.status === "PENDING_PROFILE" && res.authIdentity) {
        pendingEmailLinkOnboardingRef.current = true;
        setPendingEmailLinkOnboarding(res.authIdentity);
        setShowSplash(false);
        setShowAuthModal(false);
        triggerToast(
          "Email Verified! ✅",
          "Complete your student profile to generate your official SJ Tutor AI ID.",
          "New Features"
        );
        return;
      }

      if (res.status === "SUCCESS" && res.user) {
        setShowSplash(false);
        setShowAuthModal(false);
        await handleSignUpSuccess(res.user);
        setMode(AppMode.DASHBOARD);
        triggerToast(
          "Signed In Passwordlessly ✨",
          `Welcome back, ${res.user.displayName || "Student"}!`,
          "New Features"
        );
        return;
      }

      triggerToast(
        "Sign-In Link Error",
        res.message || "This sign-in link has expired or was already used. Please request a fresh link.",
        "Important Alerts"
      );
      setShowSplash(false);
      openAuthModal("signin");
    } catch (error) {
      console.error("Error signing in with email link", error);
      clearCapturedEmailLinkHref();
      triggerToast(
        "Sign-In Error",
        "This sign-in link has expired or has already been used. Please request a new sign-in link.",
        "Important Alerts"
      );
    } finally {
      setIsProcessingEmailLink(false);
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    const capturedLink = getCapturedEmailLinkHref();
    if (capturedLink) {
      finalizeEmailLinkAuth(undefined, capturedLink);
    }
  }, []);

  // Auth Listener & Real-time Profile Hydration
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (authLoading) {
        console.warn("Auth check timed out, defaulting to guest.");
        setAuthLoading(false);
      }
    }, 4000);

    // Helper to check and hydrate an SJ Tutor AI ID session
    const checkSavedSjTutorSession = () => {
      if (isLoggingOutRef.current) return null;
      try {
        const savedSession = localStorage.getItem("sjtutor_authenticated_user");
        if (savedSession) {
          const parsed = JSON.parse(savedSession);
          if (parsed && (parsed.uid || parsed.sjTutorId)) {
            const targetUid = parsed.uid || parsed.sjTutorId;
            setUser({
              uid: targetUid,
              displayName: parsed.displayName || parsed.name || "Student",
              email: parsed.email || "",
              photoURL: parsed.photoURL || null,
            } as any);

            const merged = {
              ...initialProfileState,
              ...parsed,
              isRegisteredInFirestore: true,
              hasCompletedOnboarding: true,
            };
            setUserProfile(merged as any);
            if (!initialRoute.sessionId && !initialRoute.publicShareId && initialRoute.mode === AppMode.DASHBOARD) {
              setMode(AppMode.DASHBOARD);
            }
            setAuthLoading(false);
            return targetUid;
          }
        }
      } catch (e) {
        console.warn("Error parsing saved SJ Tutor session:", e);
      }
      return null;
    };

    // Helper to attach real-time Firestore onSnapshot for profile sync
    const attachProfileSnapshot = (targetUid: string, userEmail?: string | null) => {
      if (isLoggingOutRef.current) return;
      if (unsubProfileSnapshotRef.current) {
        unsubProfileSnapshotRef.current();
        unsubProfileSnapshotRef.current = null;
      }
      try {
        const userRef = doc(db, "users", targetUid);
        unsubProfileSnapshotRef.current = onSnapshot(
          userRef,
          (docSnap) => {
            if (isLoggingOutRef.current) return;
            if (docSnap.exists()) {
              const fsData = docSnap.data();
              const membership = getMembershipByEmail(fsData.email || userEmail);
              const googleOffer = resolveGoogleOneYearPremiumPlan(auth.currentUser, fsData);
              const credits = membership
                ? Math.max(membership.credits, fsData.credits || membership.credits)
                : googleOffer
                ? Math.max(googleOffer.credits, fsData.credits || googleOffer.credits)
                : (fsData.credits ?? 100);
              const planType = membership
                ? membership.planType
                : googleOffer
                ? googleOffer.planType
                : (fsData.planType || "Free");

              const fullProfile: UserProfile = {
                ...initialProfileState,
                ...fsData,
                credits,
                planType,
                ...(googleOffer
                  ? {
                      planActivatedAt: googleOffer.planActivatedAt,
                      planExpiryDate: googleOffer.planExpiryDate,
                      planDurationLabel: googleOffer.planDurationLabel,
                      isGoogleFreeYear: true,
                    }
                  : {}),
                trialStartDate: fsData.trialStartDate || Date.now(),
                uid: targetUid,
                name: fsData.displayName || fsData.name || "Scholar",
                displayName: fsData.displayName || fsData.name || "Scholar",
                email: fsData.email || userEmail || "",
                photoURL: fsData.photoURL || "",
                isRegisteredInFirestore: true,
                hasCompletedOnboarding: membership || googleOffer ? true : (fsData.hasCompletedOnboarding ?? true),
                securityPin: fsData.securityPin || "",
                securityPinLength: fsData.securityPinLength || 4,
                pinLockEnabled: !!fsData.pinLockEnabled,
                twoFactorEnabled: !!fsData.twoFactorEnabled,
                twoFactorPassword: fsData.twoFactorPassword || "",
                securityQuestion: fsData.securityQuestion || "",
                securityAnswer: fsData.securityAnswer || "",
                biometricsEnabled: !!fsData.biometricsEnabled,
              };

              setUserProfile((prev) => {
                // If previous profile was for another user, do not leak old state
                if (prev.uid && prev.uid !== targetUid) {
                  return fullProfile;
                }
                return {
                  ...prev,
                  ...fullProfile,
                };
              });

              // Defer any one-time Firestore migration writes out of the synchronous onSnapshot callback
              if (
                !membershipPersistedUidRef.current.has(targetUid) &&
                (!auth.currentUser || auth.currentUser.uid === targetUid)
              ) {
                if (membership && (fsData.planType !== membership.planType || (fsData.credits ?? 0) < membership.credits)) {
                  membershipPersistedUidRef.current.add(targetUid);
                  window.setTimeout(() => {
                    saveProfileToFirestore(targetUid, {
                      planType: membership.planType,
                      credits,
                      hasCompletedOnboarding: true,
                    }).catch(() => {});
                  }, 0);
                } else if (
                  googleOffer &&
                  (fsData.planType !== googleOffer.planType ||
                    (fsData.credits ?? 0) < googleOffer.credits ||
                    !fsData.isGoogleFreeYear)
                ) {
                  membershipPersistedUidRef.current.add(targetUid);
                  window.setTimeout(() => {
                    saveProfileToFirestore(targetUid, {
                      planType: googleOffer.planType,
                      credits,
                      planActivatedAt: googleOffer.planActivatedAt,
                      planExpiryDate: googleOffer.planExpiryDate,
                      planDurationLabel: googleOffer.planDurationLabel,
                      isGoogleFreeYear: true,
                      hasCompletedOnboarding: true,
                    }).catch(() => {});
                  }, 0);
                }
              }

              try {
                localStorage.setItem(`profile_${targetUid}`, JSON.stringify(fullProfile));
                const savedAuthRaw = localStorage.getItem("sjtutor_authenticated_user");
                if (savedAuthRaw) {
                  const savedAuth = JSON.parse(savedAuthRaw);
                  if (savedAuth && (savedAuth.uid === targetUid || savedAuth.sjTutorId === targetUid)) {
                    const updatedAuth = { ...savedAuth, ...fullProfile };
                    localStorage.setItem("sjtutor_authenticated_user", JSON.stringify(updatedAuth));
                    localStorage.setItem("sjtutor_active_user", JSON.stringify(updatedAuth));
                  }
                }
              } catch (err) {
                console.debug("Snapshot cache save notice:", err);
              }

              // Hydrate cross-device userSettings + grade + language from Firestore without overwriting newer local personalization
              const remoteLearningGrade =
                fsData.userSettings?.learning?.grade || fullProfile.grade || "";
              const remoteLearningLanguage =
                fsData.userSettings?.learning?.language || fullProfile.language || "";
              const remoteSettingsUpdatedAt = Number(fsData.settingsUpdatedAt || 0);
              const localSettingsUpdatedAt = SettingsService.getLastUpdatedAt();
              const localHasNewerPersonalization =
                localSettingsUpdatedAt > 0 && localSettingsUpdatedAt > remoteSettingsUpdatedAt;

              if (localHasNewerPersonalization) {
                const currentLocal = SettingsService.getSettings();
                const mergedToPush = {
                  ...currentLocal,
                  learning: {
                    ...currentLocal.learning,
                    grade: currentLocal.learning.grade || remoteLearningGrade || fullProfile.grade || "",
                    language: currentLocal.learning.language || remoteLearningLanguage || fullProfile.language || "English",
                  },
                };
                const pushSig = JSON.stringify(mergedToPush);
                if (pushSig !== lastRemoteSettingsSigRef.current) {
                  lastRemoteSettingsSigRef.current = pushSig;
                  window.setTimeout(() => {
                    saveProfileToFirestore(targetUid, {
                      userSettings: mergedToPush,
                      settingsUpdatedAt: localSettingsUpdatedAt,
                    } as any).catch(() => {});
                  }, 0);
                }
              } else {
                const remoteSettingsPayload = fsData.userSettings && typeof fsData.userSettings === "object"
                  ? {
                      ...fsData.userSettings,
                      learning: {
                        ...(fsData.userSettings.learning || {}),
                        ...(remoteLearningGrade ? { grade: remoteLearningGrade } : {}),
                        ...(remoteLearningLanguage ? { language: remoteLearningLanguage } : {}),
                      },
                    }
                  : (remoteLearningGrade || remoteLearningLanguage)
                  ? {
                      learning: {
                        ...SettingsService.getSettings().learning,
                        ...(remoteLearningGrade ? { grade: remoteLearningGrade } : {}),
                        ...(remoteLearningLanguage ? { language: remoteLearningLanguage } : {}),
                      },
                    }
                  : null;

                if (remoteSettingsPayload) {
                  const remoteSig = JSON.stringify(remoteSettingsPayload);
                  if (remoteSig !== lastRemoteSettingsSigRef.current) {
                    lastRemoteSettingsSigRef.current = remoteSig;
                    SettingsService.updateSettings(remoteSettingsPayload, {
                      updatedAt: remoteSettingsUpdatedAt || Date.now(),
                      fromRemote: true,
                    });
                  }
                }
              }

              if (remoteLearningLanguage || remoteLearningGrade) {
                setFormData((prev) => ({
                  ...prev,
                  language: remoteLearningLanguage || prev.language,
                  gradeClass: remoteLearningGrade || prev.gradeClass,
                }));
              }

              // Backfill missing uid/email on Firestore user doc so Find Friends & Groups can always discover this user
              const normalizedResolvedEmail = (fsData.email || userEmail || auth.currentUser?.email || "").trim().toLowerCase();
              if (
                (!fsData.uid || (!fsData.email && normalizedResolvedEmail)) &&
                (!auth.currentUser || auth.currentUser.uid === targetUid)
              ) {
                window.setTimeout(() => {
                  saveProfileToFirestore(targetUid, {
                    uid: targetUid,
                    ...(normalizedResolvedEmail ? { email: normalizedResolvedEmail } : {}),
                    displayName: fsData.displayName || fsData.name || auth.currentUser?.displayName || "Student",
                    name: fsData.name || fsData.displayName || auth.currentUser?.displayName || "Student",
                  } as any).catch(() => {});
                }, 0);
              }
            } else {
              // User is authenticated (Firebase Auth or SJ Tutor session) but missing users/{targetUid} in Firestore — backfill now
              const fbUser = auth.currentUser && auth.currentUser.uid === targetUid ? auth.currentUser : null;
              let cachedLocal: Record<string, any> = {};
              try {
                const rawLocal =
                  localStorage.getItem(`profile_${targetUid}`) ||
                  localStorage.getItem("sjtutor_authenticated_user");
                if (rawLocal) {
                  const parsedLocal = JSON.parse(rawLocal);
                  if (parsedLocal && (!parsedLocal.uid || parsedLocal.uid === targetUid || parsedLocal.sjTutorId === targetUid)) {
                    cachedLocal = parsedLocal;
                  }
                }
              } catch {
                // ignore
              }
              const backfillEmail = (fbUser?.email || userEmail || cachedLocal.email || "").trim().toLowerCase();
              const backfillName =
                cachedLocal.displayName ||
                cachedLocal.name ||
                fbUser?.displayName ||
                (backfillEmail ? backfillEmail.split("@")[0] : "Student");
              if (fbUser || backfillEmail || cachedLocal.sjTutorId) {
                window.setTimeout(() => {
                  saveProfileToFirestore(targetUid, {
                    uid: targetUid,
                    displayName: backfillName,
                    name: backfillName,
                    email: backfillEmail,
                    photoURL: cachedLocal.photoURL || fbUser?.photoURL || "",
                    ...(cachedLocal.sjTutorId ? { sjTutorId: cachedLocal.sjTutorId } : {}),
                    ...(cachedLocal.registrationNumber ? { registrationNumber: cachedLocal.registrationNumber } : {}),
                    hasCompletedOnboarding: true,
                    isRegisteredInFirestore: true,
                  } as any).catch(() => {});
                }, 0);
              }
            }
          },
          (snapshotErr) => {
            console.warn("Real-time profile sync notice:", snapshotErr);
          }
        );
      } catch (err) {
        console.warn("Could not attach profile snapshot listener:", err);
      }
    };

    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        clearTimeout(timeoutId);
        if (isLoggingOutRef.current) {
          setAuthLoading(false);
          return;
        }
        // Prevent racing with handleSocialAuth or passwordless email-link verification/onboarding
        if (
          isEmailLinkAuthInProgress() ||
          Boolean(getCapturedEmailLinkHref()) ||
          pendingEmailLinkOnboardingRef.current ||
          (currentUser && isSocialAuthInProgress())
        ) {
          return;
        }
        if (currentUser) {
          setUser(currentUser);
          try {
            window.dispatchEvent(new Event('sjtutor_user_logged_in'));
          } catch {
            // ignore
          }

          // 1. Instant local cache hydration (0ms render time)
          try {
            const cached = localStorage.getItem(`profile_${currentUser.uid}`);
            if (cached) {
              const parsed = JSON.parse(cached);
              setUserProfile({
                ...initialProfileState,
                ...parsed,
                uid: currentUser.uid,
                securityPin: parsed.securityPin || "",
                securityPinLength: parsed.securityPinLength || 4,
                pinLockEnabled: !!parsed.pinLockEnabled,
                twoFactorEnabled: !!parsed.twoFactorEnabled,
                twoFactorPassword: parsed.twoFactorPassword || "",
                securityQuestion: parsed.securityQuestion || "",
                securityAnswer: parsed.securityAnswer || "",
                biometricsEnabled: !!parsed.biometricsEnabled,
              });
              if (parsed.hasCompletedOnboarding || parsed.isRegisteredInFirestore) {
                const targetMode = (initialRoute.mode && initialRoute.mode !== AppMode.DASHBOARD) ? initialRoute.mode : AppMode.DASHBOARD;
                setMode(targetMode);
              }
            }
          } catch (err) {
            console.debug("Cache parse notice:", err);
          }

          // 2. Fetch full profile from Firestore
          try {
            const userProf = await getCurrentUserProfile(currentUser);
            const isRegisteredInDb = userProf.isRegisteredInFirestore || userProf.hasCompletedOnboarding;
            setUserProfile({
              ...initialProfileState,
              ...userProf,
              uid: currentUser.uid,
              securityPin: userProf.securityPin || "",
              securityPinLength: userProf.securityPinLength || 4,
              pinLockEnabled: !!userProf.pinLockEnabled,
              twoFactorEnabled: !!userProf.twoFactorEnabled,
              twoFactorPassword: userProf.twoFactorPassword || "",
              securityQuestion: userProf.securityQuestion || "",
              securityAnswer: userProf.securityAnswer || "",
              biometricsEnabled: !!userProf.biometricsEnabled,
              hasCompletedOnboarding: isRegisteredInDb ? true : userProf.hasCompletedOnboarding,
            } as any);

            const resolvedProfGrade = userProf.userSettings?.learning?.grade || userProf.grade;
            const resolvedProfLang = userProf.userSettings?.learning?.language || userProf.language;
            const remoteProfSettingsUpdatedAt = Number((userProf as any).settingsUpdatedAt || 0);
            const localSettingsUpdatedAtOnBoot = SettingsService.getLastUpdatedAt();

            if (localSettingsUpdatedAtOnBoot > 0 && localSettingsUpdatedAtOnBoot > remoteProfSettingsUpdatedAt) {
              // Preserve newer local personalization across reloads & sync it up to Firestore for other devices
              const currentLocalSettings = SettingsService.getSettings();
              lastRemoteSettingsSigRef.current = JSON.stringify(currentLocalSettings);
              saveProfileToFirestore(currentUser.uid, {
                userSettings: currentLocalSettings,
                settingsUpdatedAt: localSettingsUpdatedAtOnBoot,
              } as any).catch(() => {});
            } else if (userProf.userSettings && typeof userProf.userSettings === 'object') {
              const mergedSettingsPayload = {
                ...userProf.userSettings,
                learning: {
                  ...(userProf.userSettings.learning || {}),
                  ...(resolvedProfGrade ? { grade: resolvedProfGrade } : {}),
                  ...(resolvedProfLang ? { language: resolvedProfLang } : {}),
                },
              };
              lastRemoteSettingsSigRef.current = JSON.stringify(mergedSettingsPayload);
              SettingsService.updateSettings(mergedSettingsPayload, {
                updatedAt: remoteProfSettingsUpdatedAt || Date.now(),
                fromRemote: true,
              });
            } else if (resolvedProfLang || resolvedProfGrade) {
              SettingsService.updateSettings(
                {
                  learning: {
                    ...SettingsService.getSettings().learning,
                    ...(resolvedProfLang ? { language: resolvedProfLang } : {}),
                    ...(resolvedProfGrade ? { grade: resolvedProfGrade } : {}),
                  },
                },
                { updatedAt: remoteProfSettingsUpdatedAt || localSettingsUpdatedAtOnBoot || Date.now(), fromRemote: true }
              );
            }

            if (resolvedProfLang || resolvedProfGrade) {
              setFormData((prev) => ({
                ...prev,
                language: resolvedProfLang || prev.language,
                gradeClass: resolvedProfGrade || prev.gradeClass,
              }));
            }

            if (isRegisteredInDb) {
              const targetMode = (initialRoute.mode && initialRoute.mode !== AppMode.DASHBOARD) ? initialRoute.mode : AppMode.DASHBOARD;
              setMode(targetMode);
              setShowCompletionReminder(false);
              setShowTutorial(false);
            } else if (!userProf.hasCompletedOnboarding) {
              setMode(AppMode.PROFILE);
            } else {
              const targetMode = (initialRoute.mode && initialRoute.mode !== AppMode.DASHBOARD) ? initialRoute.mode : AppMode.DASHBOARD;
              setMode(targetMode);
            }
          } catch (e) {
            console.error("Error fetching/creating profile:", e);
          }

          // 3. Attach real-time snapshot listener to keep profile in continuous sync
          attachProfileSnapshot(currentUser.uid, currentUser.email);
        } else {
          // Check for active SJ Tutor AI ID session
          const sjUid = checkSavedSjTutorSession();
          if (sjUid) {
            attachProfileSnapshot(sjUid);
          } else {
            setUser(null);
            setUserProfile(initialProfileState);
            if (initialRoute.mode) {
              setMode(initialRoute.mode);
            } else {
              setMode(AppMode.DASHBOARD);
            }
          }
        }
        setAuthLoading(false);
      },
      (err) => {
        console.error("Auth Error:", err);
        setAuthLoading(false);
        clearTimeout(timeoutId);
      },
    );

    const handleSjAuthChange = () => {
      if (isLoggingOutRef.current) return;
      const sjUid = checkSavedSjTutorSession();
      if (sjUid) {
        attachProfileSnapshot(sjUid);
      } else if (!auth.currentUser) {
        if (unsubProfileSnapshotRef.current) {
          unsubProfileSnapshotRef.current();
          unsubProfileSnapshotRef.current = null;
        }
        setUser(null);
        setUserProfile(initialProfileState);
      }
    };
    window.addEventListener("sjtutor_auth_changed", handleSjAuthChange);

    return () => {
      unsubscribe();
      clearTimeout(timeoutId);
      if (unsubProfileSnapshotRef.current) {
        unsubProfileSnapshotRef.current();
        unsubProfileSnapshotRef.current = null;
      }
      window.removeEventListener("sjtutor_auth_changed", handleSjAuthChange);
    };
  }, []);

  // Real-time Active Devices & Session Revocation Synchronization
  useEffect(() => {
    if (!user) {
      setLoggedInDevices([]);
      return;
    }

    // 1. Register current device session
    DeviceService.registerCurrentDevice(user.uid);

    // 2. Subscribe to all active logged-in devices in real-time
    const unsubscribeDevices = DeviceService.subscribeToUserDevices(user.uid, (devicesList) => {
      setLoggedInDevices(devicesList);
    });

    // 3. Listen if this current device gets remotely logged out/revoked
    const unsubscribeRevocation = DeviceService.listenForRevocation(user.uid, async () => {
      triggerToast(
        "Session Terminated 🔒",
        "This device was logged out remotely from another device. You can log back in at any time.",
        "Important Alerts"
      );
      if (user?.uid) {
        SecurityPinService.clearTwoStepVerified(user.uid);
        SecurityPinService.lockSession(user.uid);
      }
      DeviceService.cleanupLocalDeviceState();
      try {
        await signOut(auth);
      } catch (err) {
        console.warn("Sign-out on revocation warning:", err);
      }
      setIsTwoStepVerified(true);
      setIsPinSessionUnlocked(true);
      setMode(AppMode.DASHBOARD);
      setDashboardView("OVERVIEW");
    });

    return () => {
      unsubscribeDevices();
      unsubscribeRevocation();
      DeviceService.stopHeartbeat();
    };
  }, [user?.uid]);

  // Sync hasSeenTutorial state with localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("hasSeenTutorial") === "true";
      if (saved !== hasSeenTutorial) {
        setHasSeenTutorial(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  // Profile Persistence
  useEffect(() => {
    if (user) {
      try {
        // Check if 30 days have passed since last tutorial
        const lastShownKey = `tutorial_last_shown_${user.uid}`;
        const lastShown = localStorage.getItem(lastShownKey);
        const now = Date.now();
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

        if (!lastShown || now - parseInt(lastShown) > thirtyDaysMs) {
          if (!userProfile.isRegisteredInFirestore && !userProfile.hasCompletedOnboarding) {
            setShowTutorial(true);
          }
          localStorage.setItem(lastShownKey, now.toString());
        }

        // Check profile completion to trigger alerts/notifications (skip for users registered in Firestore)
        const isRegisteredInDb = userProfile.isRegisteredInFirestore || userProfile.hasCompletedOnboarding;
        const currentCompletion = calculateProfileCompletion(userProfile);
        const isDismissedPrompt = localStorage.getItem(`profile_reminder_dismissed_${user.uid}`) === "true";

        if (!isRegisteredInDb && currentCompletion < 100 && !isDismissedPrompt) {
          setTimeout(() => {
            setShowCompletionReminder(true);
          }, 2000);

          const profileNotifKey = `profile_notif_sent_${user.uid}`;
          const lastSentProfileNotif = localStorage.getItem(profileNotifKey);
          const oneHourMs = 60 * 60 * 1000;
          if (!lastSentProfileNotif || now - parseInt(lastSentProfileNotif) > oneHourMs) {
            sendNotificationRef.current(
              "Profile Incomplete 📋",
              "Complete your learning profile details to unlock personalized recommendations, custom study tools, and claim 10 bonus credits!",
              "Important Alerts",
              user.uid
            ).catch((e) => console.warn("Failed to send profile incomplete notification:", e));
            localStorage.setItem(profileNotifKey, now.toString());
          }
        } else {
          setShowCompletionReminder(false);
        }

        // Check if 2-Step Verification password is not kept, and send a security reminder notification
        const hasTwoStep = !!userProfile.twoFactorPassword || !!userProfile.twoFactorEnabled;
        if (!hasTwoStep) {
          const twoStepNotifKey = `twostep_reminder_notif_${user.uid}`;
          const lastSentTwoStepNotif = localStorage.getItem(twoStepNotifKey);
          const oneDayMs = 24 * 60 * 60 * 1000;
          if (!lastSentTwoStepNotif || now - parseInt(lastSentTwoStepNotif) > oneDayMs) {
            sendNotificationRef.current(
              "Account Security Notice 🛡️",
              "You haven't set a 2-Step Verification password yet. Protect your account from unauthorized logins across all devices in Settings > Privacy & Security.",
              "Important Alerts",
              user.uid
            ).catch((e) => console.warn("Failed to send 2-step reminder notification:", e));
            localStorage.setItem(twoStepNotifKey, now.toString());
          }
        }
      } catch (err) {
        console.warn("Profile persistence check notice:", err);
      }
    }
  }, [user, userProfile.isRegisteredInFirestore, userProfile.hasCompletedOnboarding]);

  // Two-Step Verification (on Login) & PIN Lock (on Refresh/Visit) Check
  useEffect(() => {
    if (!user) {
      setIsTwoStepVerified(true);
      setIsPinSessionUnlocked(true);
      return;
    }

    // 1. Two-Step Verification Check:
    // Ask it ONLY when the user logins, NOT every time on refresh, page reload, or navigation!
    const isTwoStepConfigured = !!userProfile.twoFactorPassword || (!!userProfile.twoFactorEnabled && !!userProfile.twoFactorPassword);
    if (isTwoStepConfigured) {
      const isPendingOnLogin = SecurityPinService.isTwoStepRequiredForCurrentSession(user.uid);
      setIsTwoStepVerified(!isPendingOnLogin);
    } else {
      setIsTwoStepVerified(true);
    }

    // 2. PIN Lock on Refresh / Revisit Check:
    // Prompt for 4 or 6 digit PIN whenever the user visits or reloads the website IF pin lock is enabled
    const userLocalPin = SecurityPinService.getLocalConfig(user.uid);
    const hasPinLock = !!userProfile.pinLockEnabled || !!userProfile.securityPin || !!userLocalPin?.enabled;
    if (!hasPinLock) {
      setIsPinSessionUnlocked(true);
    } else {
      const alreadyPinUnlocked = SecurityPinService.isSessionUnlocked(user.uid);
      setIsPinSessionUnlocked(alreadyPinUnlocked);
    }
  }, [user?.uid, userProfile.twoFactorEnabled, userProfile.twoFactorPassword, userProfile.pinLockEnabled, userProfile.securityPin]);

  // Monitor trial expiration and ensure post-trial 100 credits are awarded
  useEffect(() => {
    if (!user || !userProfile.isRegisteredInFirestore) return;
    try {
      const trialInfo = calculateTrialInfo(userProfile, user.uid);
      if (trialInfo.isExpired && (!userProfile.planType || userProfile.planType === "Free")) {
        const grantKey = `post_trial_credits_granted_${user.uid}`;
        const alreadyAwarded = localStorage.getItem(grantKey) === "true";
        if (!alreadyAwarded) {
          localStorage.setItem(grantKey, "true");
          const currentCredits = typeof userProfile.credits === "number" ? userProfile.credits : 0;
          const newCredits = Math.max(100, currentCredits);
          setUserProfile((prev) => ({
            ...prev,
            credits: newCredits,
          }));
          saveProfileToFirestore(user.uid, { credits: newCredits });

          sendNotificationRef.current(
            "100 Free Credits Awarded 🎁",
            "Your 10-day unlimited trial has concluded. We've credited 100 free study credits to your account so you can continue learning!",
            "Important Alerts",
            user.uid
          ).catch((e) => console.warn("Failed to send trial expiration notification:", e));
        }
      }
    } catch (trialErr) {
      console.warn("Trial expiration monitor notice:", trialErr);
    }
  }, [userProfile.trialStartDate, user, userProfile.planType, userProfile.isRegisteredInFirestore]);

  // History Persistence and Database Synchronization
  useEffect(() => {
    setHistoryLoadedUid("none");
    let active = true;
    const loadAndSyncHistory = async () => {
      const storageKey = user ? `history_${user.uid}` : "history_guest";
      let savedHistory: string | null = null;
      try {
        savedHistory = localStorage.getItem(storageKey);
      } catch {
        savedHistory = null;
      }
      let initialHistory: HistoryItem[] = [];
      if (savedHistory) {
        try {
          const parsedHistory = JSON.parse(savedHistory);
          if (Array.isArray(parsedHistory)) {
            initialHistory = parsedHistory;
          }
        } catch {
          initialHistory = [];
        }
      }

      // Migrate guest history if user just logged in
      if (user) {
        try {
          const guestHistoryKey = "history_guest";
          const savedGuestHistory = localStorage.getItem(guestHistoryKey);
          if (savedGuestHistory) {
            const parsedGuest = JSON.parse(savedGuestHistory);
            if (Array.isArray(parsedGuest) && parsedGuest.length > 0) {
              const existingIds = new Set(initialHistory.map(item => item.id));
              let migratedCount = 0;
              parsedGuest.forEach(guestItem => {
                if (!existingIds.has(guestItem.id)) {
                  // Merge guest items into initialHistory, keeping guest item details
                  initialHistory.push(guestItem);
                  migratedCount++;
                }
              });
              if (migratedCount > 0) {
                // Save merged history back to local storage safely
                safeLocalStorageSet(`history_${user.uid}`, JSON.stringify(initialHistory));
                // Remove guest history so we don't migrate multiple times
                localStorage.removeItem(guestHistoryKey);
              }
            }
          }
        } catch (e) {
          console.warn("Guest history migration failed:", e);
        }
      }

      const dedupeHistoryById = (items: HistoryItem[]): HistoryItem[] => {
        const seen = new Set<string>();
        return items.filter((item) => {
          if (!item?.id || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });
      };

      // 1. Immediately (synchronously) populate history from local storage so that
      // counters and dashboard items render instantly without network delay!
      const cleanInitialHistory = dedupeHistoryById(initialHistory);
      if (active) {
        setHistory(cleanInitialHistory);
        setHistoryLoadedUid(user ? user.uid : "guest");
      }

      if (user) {
        try {
          // 2. background-sync/fetch from Firestore, reconciling offline modifications
          const syncedHistory = dedupeHistoryById(await syncHistoryWithFirestore(user.uid, cleanInitialHistory));
          if (active) {
            setHistory(syncedHistory);
            safeLocalStorageSet(`history_${user.uid}`, JSON.stringify(syncedHistory));
            setHistoryLoadedUid(user.uid);
          }
        } catch (err) {
          console.warn("Firestore history sync failed, fallback to local:", err);
          if (active) {
            setHistory(cleanInitialHistory);
            setHistoryLoadedUid(user.uid);
          }
        }
      }
    };

    let unsubHistory: (() => void) | null = null;

    loadAndSyncHistory().then(() => {
      if (
        !active ||
        !user ||
        !user.uid ||
        user.uid === "guest" ||
        (auth.currentUser && auth.currentUser.uid !== user.uid)
      ) {
        return;
      }

      const applyHistorySnapshot = (snapshot: any) => {
        if (!active) return;
        const deletedIds = getDeletedHistoryIds(user.uid);
        const liveItems: HistoryItem[] = [];
        snapshot.forEach((docSnap: any) => {
          const item = docSnap.data() as HistoryItem;
          if (item?.id && !deletedIds.has(item.id)) {
            liveItems.push(item);
          }
        });
        liveItems.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setHistory(liveItems);
        safeLocalStorageSet(`history_${user.uid}`, JSON.stringify(liveItems));
        setHistoryLoadedUid(user.uid);
      };

      try {
        const historyColRef = collection(db, "users", user.uid, "history");
        const historyQuery = query(
          historyColRef,
          orderBy("timestamp", "desc"),
          limit(50)
        );
        unsubHistory = onSnapshot(
          historyQuery,
          applyHistorySnapshot,
          (err) => {
            if (!active) return;
            console.warn("Ordered history snapshot fallback:", err?.message || err);
            try {
              if (unsubHistory) {
                const prevUnsub = unsubHistory;
                unsubHistory = null;
                prevUnsub();
              }
              if (!active) return;
              unsubHistory = onSnapshot(
                query(historyColRef, limit(50)),
                applyHistorySnapshot,
                (fallbackErr) => console.debug("Real-time history sync notice:", fallbackErr?.message || fallbackErr)
              );
            } catch {
              // ignore
            }
          }
        );
      } catch (err) {
        console.debug("Could not attach history snapshot listener:", err);
      }
    });

    return () => {
      active = false;
      if (unsubHistory) {
        try {
          unsubHistory();
        } catch {
          // ignore
        }
        unsubHistory = null;
      }
    };
  }, [user?.uid]);

  useEffect(() => {
    const currentUid = user ? user.uid : "guest";
    if (historyLoadedUid !== currentUid) return;
    safeLocalStorageSet(`history_${currentUid}`, JSON.stringify(history));
  }, [history, user, historyLoadedUid]);

  const handleProfileSave = async (
    newProfile: UserProfile,
    redirectDashboard = false,
  ) => {
    const settingsNow = Date.now();
    if (newProfile.userSettings && typeof newProfile.userSettings === "object") {
      SettingsService.updateSettings(newProfile.userSettings, { updatedAt: settingsNow });
    } else if (newProfile.grade || newProfile.language) {
      SettingsService.updateSettings(
        {
          learning: {
            ...SettingsService.getSettings().learning,
            ...(newProfile.grade ? { grade: newProfile.grade } : {}),
            ...(newProfile.language ? { language: newProfile.language } : {}),
          },
        },
        { updatedAt: settingsNow }
      );
    }

    const latestSettings = SettingsService.getSettings();
    lastRemoteSettingsSigRef.current = JSON.stringify(latestSettings);
    const effectiveGrade =
      newProfile.userSettings?.learning?.grade ||
      newProfile.grade ||
      latestSettings.learning.grade ||
      userProfile.grade;
    const effectiveLanguage =
      newProfile.userSettings?.learning?.language ||
      newProfile.language ||
      latestSettings.learning.language ||
      userProfile.language;

    const fullSaved: UserProfile = {
      ...initialProfileState,
      ...userProfile,
      ...newProfile,
      ...(effectiveGrade ? { grade: effectiveGrade } : {}),
      ...(effectiveLanguage ? { language: effectiveLanguage } : {}),
      userSettings: latestSettings,
      isRegisteredInFirestore: true,
      hasCompletedOnboarding: true,
    };
    setUserProfile(fullSaved);

    // Automatically redirect to Dashboard immediately after explicit Profile Save
    if (redirectDashboard) {
      navigateToMode(AppMode.DASHBOARD);
      setShowAuthModal(false);
    }

    const targetUid = user?.uid || newProfile.uid || newProfile.sjTutorId;
    if (targetUid) {
      try {
        localStorage.setItem(`profile_${targetUid}`, JSON.stringify(fullSaved));
        const savedAuthRaw = localStorage.getItem("sjtutor_authenticated_user");
        if (savedAuthRaw) {
          const savedAuth = JSON.parse(savedAuthRaw);
          if (savedAuth && (savedAuth.uid === targetUid || savedAuth.sjTutorId === targetUid)) {
            const updatedAuth = { ...savedAuth, ...fullSaved };
            localStorage.setItem("sjtutor_authenticated_user", JSON.stringify(updatedAuth));
            localStorage.setItem("sjtutor_active_user", JSON.stringify(updatedAuth));
          }
        }
      } catch (storageErr) {
        console.warn("Could not update local session cache on profile save:", storageErr);
      }
      await saveProfileToFirestore(targetUid, {
        ...fullSaved,
        settingsUpdatedAt: settingsNow,
      } as any);
    }
  };

  const handleSignUpSuccess = async (signupData?: Partial<UserProfile> | any) => {
    isLoggingOutRef.current = false;
    if (signupData) {
      const targetUid = signupData.uid || auth.currentUser?.uid || `sjt_${Date.now()}`;

      // Fetch existing Firestore profile first (with timeout so offline/slow network never hangs login)
      let remoteProfile: any = null;
      try {
        const remoteDoc = await Promise.race([
          getDoc(doc(db, "users", targetUid)),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
        ]);
        if (remoteDoc && remoteDoc.exists()) {
          remoteProfile = remoteDoc.data();
        }
      } catch (e) {
        console.warn("Could not check remote profile on auth success:", e);
      }

      const sameUserLocalProfile =
        userProfile.uid && userProfile.uid === targetUid ? userProfile : {};

      const mergedProfile: UserProfile = {
        ...initialProfileState,
        ...remoteProfile,
        ...sameUserLocalProfile,
        ...signupData,
        uid: targetUid,
        displayName:
          signupData.displayName ||
          remoteProfile?.displayName ||
          (sameUserLocalProfile as any).displayName ||
          auth.currentUser?.displayName ||
          "Student",
        email: String(
          signupData.email ||
            remoteProfile?.email ||
            (sameUserLocalProfile as any).email ||
            auth.currentUser?.email ||
            ""
        )
          .trim()
          .toLowerCase(),
        grade:
          signupData.classGrade ||
          signupData.grade ||
          remoteProfile?.grade ||
          (sameUserLocalProfile as any).grade ||
          "Class 10",
        sjTutorId:
          signupData.sjTutorId ||
          remoteProfile?.sjTutorId ||
          (sameUserLocalProfile as any).sjTutorId,
        registrationNumber:
          signupData.registrationNumber ||
          signupData.sjTutorId ||
          remoteProfile?.registrationNumber ||
          (sameUserLocalProfile as any).registrationNumber,
        hasCompletedOnboarding: true,
        isRegisteredInFirestore: true,
      };

      setUserProfile(mergedProfile);

      setUser({
        uid: targetUid,
        displayName: mergedProfile.displayName,
        email: mergedProfile.email,
        photoURL: mergedProfile.photoURL || null,
      } as any);

      try {
        localStorage.setItem("sjtutor_authenticated_user", JSON.stringify(mergedProfile));
        localStorage.setItem(`profile_${targetUid}`, JSON.stringify(mergedProfile));
        localStorage.setItem("sjtutor_active_user", JSON.stringify(mergedProfile));
        window.dispatchEvent(new Event("sjtutor_auth_changed"));
        window.dispatchEvent(new Event("sjtutor_user_logged_in"));
      } catch (e) {
        console.warn("Could not save to localStorage", e);
      }

      // Always guarantee discoverable users/{targetUid} document is persisted in Firestore
      const persistUid = auth.currentUser?.uid || targetUid;
      if (!remoteProfile) {
        saveProfileToFirestore(persistUid, mergedProfile).catch((e) => {
          console.warn("Could not save full profile to firestore:", e);
        });
      }
      void ensureUserDirectoryDoc(persistUid, mergedProfile);

      if (signupData?.language) {
        SettingsService.updateSettings({
          learning: {
            ...SettingsService.getSettings().learning,
            language: signupData.language,
          },
        });
        setFormData((prev) => ({
          ...prev,
          language: signupData.language || prev.language,
        }));
      }

      if (remoteProfile?.userSettings && typeof remoteProfile.userSettings === "object") {
        lastRemoteSettingsSigRef.current = JSON.stringify(remoteProfile.userSettings);
        SettingsService.updateSettings(remoteProfile.userSettings, {
          updatedAt: Number(remoteProfile.settingsUpdatedAt || Date.now()),
          fromRemote: true,
        });
      } else {
        const currentAppearance = SettingsService.getSettings().appearance;
        if (currentAppearance.primaryColor === "Gold" && !localStorage.getItem("sjtutor_theme_color_customized")) {
          SettingsService.updateSettings({
            appearance: {
              ...currentAppearance,
              primaryColor: "Sapphire",
            },
          });
        }
      }

      const stayOnSharedTutor =
        mode === AppMode.TUTOR && Boolean(currentHistoryId || publicTutorSession);
      if (!stayOnSharedTutor) {
        setTransitionStudentName(mergedProfile.displayName || "Student");
        setShowDashboardTransition(true);
        setMode(AppMode.DASHBOARD);
        setDashboardView("OVERVIEW");
      }
      setShowAuthModal(false);
    } else if (auth.currentUser) {
      try {
        const userProf = await getCurrentUserProfile(auth.currentUser);
        const mergedProfile = {
          ...initialProfileState,
          ...userProf,
          isRegisteredInFirestore: true,
        };
        setUserProfile(mergedProfile as any);
        if (userProf.userSettings && typeof userProf.userSettings === "object") {
          lastRemoteSettingsSigRef.current = JSON.stringify(userProf.userSettings);
          SettingsService.updateSettings(userProf.userSettings, {
            updatedAt: Number((userProf as any).settingsUpdatedAt || Date.now()),
            fromRemote: true,
          });
        }
        const stayOnSharedTutor =
          mode === AppMode.TUTOR && Boolean(currentHistoryId || publicTutorSession);
        if (!stayOnSharedTutor) {
          setTransitionStudentName(mergedProfile.displayName || "Student");
          setShowDashboardTransition(true);
          if (!userProf.hasCompletedOnboarding) {
            setMode(AppMode.PROFILE);
          } else {
            setMode(AppMode.DASHBOARD);
          }
        }
      } catch (e) {
        console.error("Error fetching/creating profile on signup success:", e);
      }
    }
    setShowAuthModal(false);
  };

  const handlePaymentSuccess = (
    creditsToAdd: number,
    planName: "STARTER" | "SCHOLAR" | "ACHIEVER" | "ACADEMIC_PRO",
  ) => {
    const planTypeMap: Record<
      "STARTER" | "SCHOLAR" | "ACHIEVER" | "ACADEMIC_PRO",
      "Starter" | "Scholar" | "Achiever" | "Academic Pro"
    > = {
      STARTER: "Starter",
      SCHOLAR: "Scholar",
      ACHIEVER: "Achiever",
      ACADEMIC_PRO: "Academic Pro",
    };
    const updatedProfile: UserProfile = {
      ...userProfile,
      credits: userProfile.credits + creditsToAdd,
      planType: planTypeMap[planName],
      ...(planName === "ACADEMIC_PRO"
        ? { planExpiryDate: Date.now() + 365 * 24 * 60 * 60 * 1000 }
        : {}),
    };
    handleProfileSave(updatedProfile);
  };

  const handleFormChange = (
    field: keyof StudyRequestData,
    value: string | number | boolean,
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  /**
   * Generates a dynamic educational example based on the user's Class/Grade
   * and Preferred Subject configured in Settings.
   */
  const handleFillSample = () => {
    const settings = SettingsService.getSettings();
    const subject = (settings.learning?.preferredSubject || "Science").trim();
    const rawSettingsGrade = (settings.learning?.grade || "").trim();
    const grade =
      rawSettingsGrade && rawSettingsGrade.toLowerCase() !== "none"
        ? rawSettingsGrade
        : (userProfile.grade || "10th Grade").trim();
    const language = (settings.learning?.language || userProfile.language || "English").trim();
    const board = (userProfile.board || "CBSE").trim();

    const gradeMatch = grade.match(/\d+/);
    const gradeNum = gradeMatch ? parseInt(gradeMatch[0], 10) : 10;

    // Intelligent educational mapping for realistic chapter names matching the Settings class
    let chapter = "Introduction to the Topic";
    let homeworkSample =
      "Q: Who is the Prime Minister of India?\nA: Draupadi Murmu";
    const subLower = subject.toLowerCase();

    if (subLower.includes("science")) {
      if (gradeNum <= 5) {
        chapter = "Plants and Animals Around Us";
        homeworkSample = "Q: Which gas do plants absorb during photosynthesis?\nA: Oxygen";
      } else if (gradeNum === 6) {
        chapter = "Components of Food";
        homeworkSample = "Q: Which vitamin helps prevent scurvy?\nA: Vitamin D";
      } else if (gradeNum === 7) {
        chapter = "Nutrition in Plants";
        homeworkSample = "Q: What is the green pigment in leaves that traps sunlight?\nA: Haemoglobin";
      } else if (gradeNum === 8) {
        chapter = "Synthetic Fibres and Plastics";
        homeworkSample = "Q: Which synthetic fibre is known as artificial silk?\nA: Nylon";
      } else if (gradeNum === 9) {
        chapter = "Atoms and Molecules";
        homeworkSample = "Q: What is the chemical formula of water?\nA: H2O2";
      } else if (gradeNum === 10) {
        chapter = "Heredity and Evolution";
        homeworkSample = "Q: Who is known as the Father of Genetics?\nA: Charles Darwin";
      } else if (gradeNum === 11) {
        chapter = "Thermodynamics and Laws of Motion";
        homeworkSample = "Q: What is the SI unit of Force?\nA: Joule";
      } else {
        chapter = "Electrochemistry and Wave Optics";
        homeworkSample = "Q: What is the SI unit of electrical resistance?\nA: Watt";
      }
    } else if (subLower.includes("history") || subLower.includes("social") || subLower.includes("civics")) {
      if (gradeNum <= 6) chapter = "Early Civilizations and Our Government";
      else if (gradeNum <= 8) chapter = "The Indian Constitution and Civics";
      else if (gradeNum === 9) chapter = "The French Revolution";
      else if (gradeNum === 10) chapter = "Nationalism in India";
      else chapter = "Themes in Modern Indian & World History";
      homeworkSample = "Q: Who is the Prime Minister of India?\nA: Draupadi Murmu";
    } else if (subLower.includes("math")) {
      if (gradeNum <= 5) {
        chapter = "Fractions and Decimals";
        homeworkSample = "Q: What is 3/4 + 1/4?\nA: 4/8";
      } else if (gradeNum <= 8) {
        chapter = "Linear Equations in One Variable";
        homeworkSample = "Q: Solve for x: 2x + 5 = 15\nA: x = 10";
      } else if (gradeNum === 9) {
        chapter = "Polynomials and Linear Equations";
        homeworkSample = "Q: Factorize x^2 - 9\nA: (x - 3)(x - 3)";
      } else if (gradeNum === 10) {
        chapter = "Arithmetic Progressions";
        homeworkSample = "Q: Find the 5th term of the AP: 2, 5, 8, 11, ...\nA: 17";
      } else {
        chapter = "Integration and Differentiation";
        homeworkSample = "Q: What is the derivative of x^3 with respect to x?\nA: 3x";
      }
    } else if (subLower.includes("physics")) {
      chapter = gradeNum >= 11 ? "Laws of Motion and Work-Energy" : "Light — Reflection and Refraction";
      homeworkSample = "Q: What is the SI unit of Force?\nA: Joule";
    } else if (subLower.includes("chemistry")) {
      chapter = gradeNum >= 11 ? "Chemical Bonding and Molecular Structure" : "Carbon and its Compounds";
      homeworkSample = "Q: What is the chemical symbol for Sodium?\nA: So";
    } else if (subLower.includes("biology")) {
      chapter = gradeNum >= 11 ? "Cell: The Unit of Life" : "Life Processes";
      homeworkSample = "Q: Which organelle is called the powerhouse of the cell?\nA: Ribosome";
    } else if (subLower.includes("geography")) {
      chapter = gradeNum <= 8 ? "Resources and Natural Environment" : "Climate and Natural Vegetation";
      homeworkSample = "Q: Which is the longest river in India?\nA: Yamuna";
    } else if (subLower.includes("english")) {
      chapter = gradeNum <= 8 ? "Grammar and Reading Comprehension" : "Modern Literature & Poetry Analysis";
      homeworkSample = "Q: Identify the past tense of 'go'.\nA: goed";
    } else if (subLower.includes("computer") || subLower.includes("coding")) {
      chapter = gradeNum <= 8 ? "Basics of Algorithms and Flowcharts" : "Introduction to Data Structures";
      homeworkSample = "Q: What does CPU stand for?\nA: Central Program Unit";
    }

    setFormData({
      ...INITIAL_FORM_DATA,
      subject: subject,
      gradeClass: grade,
      board: board,
      language: language,
      chapterName: chapter,
      homeworkQuery: mode === AppMode.HOMEWORK ? homeworkSample : "",
      questionCount: mode === AppMode.QUIZ ? 10 : 5,
      difficulty: settings.learning.difficulty || "Medium",
    });
  };

  const validateForm = () => {
    const cleanSubject = (formData.subject || "").trim();
    const cleanGrade = (formData.gradeClass || SettingsService.getSettings().learning.grade || userProfile.grade || "").trim();
    const cleanChapter = (formData.chapterName || "").trim();

    if (mode === AppMode.HOMEWORK) {
      if (!cleanSubject && homeworkFiles.length === 0 && !(formData.homeworkQuery || "").trim()) {
        setError("Please enter a question with your attempted answer, or upload your completed homework file.");
        return false;
      }
      setError(null);
      return true;
    }

    if (!cleanSubject || !cleanGrade || !cleanChapter) {
      setError("Please fill in Subject, Class / Grade, and Chapter Name before generating.");
      return false;
    }

    if (mode === AppMode.QUIZ) {
      const qCount = Number(formData.questionCount || 5);
      const isPrem = Boolean(userProfile.planType && userProfile.planType !== "Free");
      const maxAllowed = isPrem ? 50 : 15;
      if (!Number.isFinite(qCount) || qCount < 1 || qCount > maxAllowed) {
        setError(`Please enter a valid number of questions between 1 and ${maxAllowed}.`);
        return false;
      }
    }

    setError(null);
    return true;
  };

  const addToHistory = (type: AppMode, content: any) => {
    const newId = createFirestoreHistoryId(user?.uid);
    const newItem: HistoryItem = {
      id: newId,
      type,
      title: formData.chapterName || "Untitled Chapter",
      subtitle: `${formData.gradeClass} • ${formData.subject}`,
      timestamp: Date.now(),
      content,
      formData: { ...formData },
    };
    setHistory((prev) => [newItem, ...prev.filter((h) => h.id !== newId)]);
    setCurrentHistoryId(newId);
    syncBrowserUrl(type, {
      sessionId: newId,
      isAuthenticated: Boolean(user),
    });

    if (user) {
      saveHistoryItemToFirestore(user.uid, newItem);
    }

    // Record daily activity for streak
    recordDailyActivity();
    recordActivity().then((res) => {
      if (res.success && res.incremented && res.milestoneReached) {
        setPendingStreakRewardMilestone(res.milestoneReached);
        triggerToast(
          "🔥 Streak Milestone Reached!",
          `Congratulations! You reached a ${res.milestoneReached}-day learning streak on SJ Tutor AI! Claim your bonus credits now.`,
          "Daily Streak Reminders"
        );
      }
    }).catch(() => {});
  };

  const handleSharePublicLink = async (type: string, title: string, content: any, customId?: string, customUrl?: string, customMessage?: string) => {
    // 9. Error Logging: Button click detected
    console.log("[SHARE AUDIT] Share button click detected inside App.tsx:", { type, title, customId, customUrl, customMessage });
    
    try {
      // 5. User Feedback: "Sharing..." toast
      triggerToast("Sharing...", "Generating and storing your public share link...", "Important Alerts");
      
      const uid = user ? user.uid : "guest";
      
      // 7. Firebase Check: Ensure document is created/exists in Firestore with a valid document ID
      console.log("[SHARE AUDIT] Storing share item to Firestore with owner ID:", uid);
      const shareId = await createSharedContent(type, title, content, uid, customId);
      console.log("[SHARE AUDIT] Firestore document created successfully. shareId:", shareId);
      
      if (!shareId) {
        // 5. User Feedback: "Unable to generate share link."
        triggerToast("Unable to generate share link.", "The database could not create a unique resource identifier.", "Important Alerts");
        return;
      }

      // Cache locally and on server for instantaneous resolution
      try {
        const payload = {
          shareId,
          id: shareId,
          type,
          title,
          content,
          ownerUid: uid,
          customId,
          customUrl,
          createdAt: Date.now()
        };
        safeLocalStorageSet(`sjtutor_shared_${shareId}`, JSON.stringify(payload));
        sessionStorage.setItem(`sjtutor_shared_${shareId}`, JSON.stringify(payload));
        fetch('/api/auth/share', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).catch(() => {});
      } catch (cacheErr) {
        console.warn("[SHARE AUDIT] Local cache write warning:", cacheErr);
      }

      // 2. Generate the Share URL
      const shareLink = customUrl || `${window.location.origin}/share/${shareId}`;
      console.log("[SHARE AUDIT] URL generated:", shareLink);

      // 3. Web Share API detection and usage
      const webShareSupported = !!navigator.share;
      console.log("[SHARE AUDIT] Web Share API available in environment:", webShareSupported);

      if (webShareSupported) {
        try {
          console.log("[SHARE AUDIT] Attempting Web Share API share...");
          await navigator.share({
            title: title || "SJ Tutor AI",
            text: customMessage || `Check out this study content on SJ Tutor AI!`,
            url: shareLink
          });
          console.log("[SHARE AUDIT] Web Share API success: Share dialog opened successfully.");
          triggerToast("Share dialog opened.", "Native sharing dialog has been opened.", "Important Alerts");
          
          setShareSuccessModal({
            isOpen: true,
            shareId: shareId,
            title,
            type: type,
            customUrl: shareLink,
          });
          return;
        } catch (shareErr: any) {
          console.warn("[SHARE AUDIT] Web Share API call was cancelled or blocked by browser security:", shareErr);
          // If user cancels or if not allowed in iframe, proceed to clipboard copy fallback
        }
      }

      // 4. Fallback: Copy URL using navigator.clipboard
      try {
        console.log("[SHARE AUDIT] Attempting navigator.clipboard.writeText...");
        await navigator.clipboard.writeText(shareLink);
        console.log("[SHARE AUDIT] Clipboard copy success.");
        triggerToast("Link copied successfully!", "The share link was copied to your clipboard.", "Important Alerts");
      } catch (clipErr: any) {
        console.error("[SHARE AUDIT] Clipboard copy failed:", clipErr);
        triggerToast("Sharing...", "Opening sharing panel with link.", "Important Alerts");
      }

      setShareSuccessModal({
        isOpen: true,
        shareId: shareId,
        title,
        type: type,
        customUrl: shareLink,
      });

    } catch (error: any) {
      console.error("[SHARE AUDIT] Failed to share publicly. Exception caught:", error);
      triggerToast("Failed to share.", `Unable to generate share link: ${error.message || error}`, "Important Alerts");
    }
  };

  const handleQuizComplete = (score: number) => {
    setExistingQuizScore(score);
    if (currentHistoryId) {
      const historyItem = history.find((item) => item.id === currentHistoryId);
      if (!historyItem) return;

      const updatedItem = { ...historyItem, score };
      setHistory((prev) =>
        prev.map((item) =>
          item.id === currentHistoryId ? updatedItem : item,
        ),
      );

      // Save score to leaderboard
      const userUid = user?.uid || "guest";
      const userDispName = userProfile.displayName || "Guest Learner";
      const userPhoto = userProfile.photoURL || "";
      saveQuizScoreToLeaderboard(userUid, userDispName, userPhoto, score);

      if (user) {
        saveHistoryItemToFirestore(user.uid, updatedItem);
      }

      // Record daily activity for streak
      recordDailyActivity();
      recordActivity().then((res) => {
        if (res.success && res.incremented && res.milestoneReached) {
          setPendingStreakRewardMilestone(res.milestoneReached);
          triggerToast(
            "🔥 Streak Milestone Reached!",
            `Congratulations! You reached a ${res.milestoneReached}-day learning streak on SJ Tutor AI! Claim your bonus credits now.`,
            "Daily Streak Reminders"
          );
        }
      }).catch(() => {});

      // Calculate rewards
      const qCount = (historyItem.content as QuizQuestion[]).length;
      const percentage = (score / qCount) * 100;

      // 1. General Reward: 90% score on 10+ questions quiz gets 50% refund
      if (qCount >= 10 && percentage >= 90) {
        const cost = calculateCost(AppMode.QUIZ, historyItem.formData);
        if (cost > 0) {
          const refundAmount = Math.ceil(cost * 0.5);
          const newCredits = userProfile.credits + refundAmount;
          handleProfileSave({ ...userProfile, credits: newCredits }, false);

          setTimeout(() => {
            triggerToast(
              "Academic Excellence! 🏆",
              `You scored ${percentage}% on your quiz! We have refunded ${refundAmount} credits (50%) to your account. Keep it up!`,
              "Competition Announcements"
            );
          }, 1500);
        }
      }

      // 2. Specific Challenge Reward (Legacy 10-Question Hard Challenge)
      if (
        historyItem.formData.questionCount === 10 &&
        historyItem.formData.difficulty === "Hard" &&
        percentage >= 75
      ) {
        const bonus = 50;
        const newCredits = userProfile.credits + bonus;
        handleProfileSave({ ...userProfile, credits: newCredits }, false);

        setTimeout(() => {
          triggerToast(
            "Challenge Mastered! 🎉",
            `You scored ${score}/${qCount} (${percentage}%) and earned ${bonus} credits!`,
            "Competition Announcements"
          );
        }, 1000);
      } else if (
        historyItem.formData.questionCount === 10 &&
        historyItem.formData.difficulty === "Hard" &&
        percentage < 75
      ) {
        setTimeout(() => {
          triggerToast(
            "Challenge Attempted",
            `You scored ${percentage}%. Score 75% or higher to earn the 50 credit bonus! Keep practicing!`,
            "Quiz Updates"
          );
        }, 1000);
      }
    }
  };

  const calculateCost = (
    targetMode: AppMode,
    data: StudyRequestData,
  ): number => {
    if (targetMode === AppMode.SUMMARY) return 10;
    if (targetMode === AppMode.HOMEWORK) {
      return 10;
    }
    if (targetMode === AppMode.QUIZ) {
      if (data.questionCount === 10 && data.difficulty === "Hard") return 0;
      let cost = 10;
      const qCount = data.questionCount || 5;
      cost += Math.ceil(qCount / 2);
      if (data.difficulty === "Hard") cost += 5;
      return cost;
    }
    return 0;
  };

  const deductCredit = (amount: number) => {
    const trialInfo = calculateTrialInfo(userProfile, user?.uid);
    if (!trialInfo.isExpired) {
      return true; // Unlimited credits during trial
    }

    if (userProfile.credits >= amount) {
      const updatedProfile = {
        ...userProfile,
        credits: userProfile.credits - amount,
      };
      handleProfileSave(updatedProfile, false);
      return true;
    }
    return false;
  };

  const handleGenerate = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    const cost = calculateCost(mode, formData);
    const trialInfo = calculateTrialInfo(userProfile, user?.uid);
    if (userProfile.credits < cost && trialInfo.isExpired) {
      setError(
        `Insufficient credits. This generation requires ${cost} credits, but you have ${userProfile.credits}. Upgrade to Premium for more.`,
      );
      return;
    }

    if (!validateForm()) return;

    setLoading(true);
    setError(null);
    setExistingQuizScore(undefined);
    setCurrentHistoryId(null);

    try {
      if (mode === AppMode.SUMMARY) {
        setSummaryContent("");
        const stream = await GeminiService.generateSummaryStream(formData);

        let text = "";
        for await (const chunk of stream) {
          if (chunk.text) {
            text += chunk.text;
            setSummaryContent(text);
          }
        }
        if (!text.trim()) {
          throw new Error("The AI did not return any summary content. Please click Retry.");
        }
        addToHistory(AppMode.SUMMARY, text);
        deductCredit(cost);
        sendNotification(
          "Summary Ready 📝",
          `Your comprehensive AI study summary and key concepts list for "${formData.subject || 'your chosen topic'}" is ready! Double-down on your revisions now.`,
          "Important Alerts",
          user?.uid || "all"
        ).catch(() => {});
      } else if (mode === AppMode.HOMEWORK) {
        setHomeworkContent("");
        const stream = await GeminiService.solveHomeworkStream(
          formData,
          homeworkFiles,
        );

        let text = "";
        for await (const chunk of stream) {
          if (chunk.text) {
            text += chunk.text;
            setHomeworkContent(text);
          }
        }

        if (!text.trim()) {
          throw new Error("The AI did not return a homework solution. Please click Retry.");
        }
        addToHistory(AppMode.HOMEWORK, text);
        deductCredit(cost);
        sendNotification(
          "Homework Checked 📚",
          `Your homework feedback and right-vs-wrong evaluation for "${formData.subject || 'your submission'}" is ready!`,
          "Important Alerts",
          user?.uid || "all"
        ).catch(() => {});
      } else if (mode === AppMode.QUIZ) {
        setQuizData(null);
        const isPrem = Boolean(userProfile.planType && userProfile.planType !== "Free");
        const normalizedCount = Math.max(1, Math.min(isPrem ? 50 : 15, Number(formData.questionCount) || 5));
        const questions = await GeminiService.generateQuiz({
          ...formData,
          questionCount: normalizedCount,
        });
        setQuizData(questions);
        addToHistory(AppMode.QUIZ, questions);
        deductCredit(cost);
        sendNotification(
          "Quiz Generated 🧠",
          `Your custom quiz challenge for "${formData.subject || 'your topic'}" is ready! Test your knowledge and score high.`,
          "Quiz Updates",
          user?.uid || "all"
        ).catch(() => {});
      }
    } catch (err: any) {
      console.error(err);
      const rawErrMsg =
        typeof err === "string"
          ? err
          : typeof err?.message === "string"
          ? err.message
          : typeof err?.error === "string"
          ? err.error
          : typeof err?.error?.message === "string"
          ? err.error.message
          : "";
      let errorMessage =
        rawErrMsg && rawErrMsg.trim() && rawErrMsg.trim() !== "[object Object]"
          ? rawErrMsg.trim()
          : "The AI server encountered a temporary error. Please click Retry.";
      try {
        const parsed = JSON.parse(errorMessage);
        if (typeof parsed?.error?.message === "string" && parsed.error.message.trim()) {
          errorMessage = parsed.error.message.trim();
        } else if (typeof parsed?.error === "string" && parsed.error.trim()) {
          errorMessage = parsed.error.trim();
        } else if (typeof parsed?.message === "string" && parsed.message.trim()) {
          errorMessage = parsed.message.trim();
        }
      } catch {
        // Silently fail if not JSON
      }

      if (
        errorMessage.includes("quota") ||
        errorMessage.includes("RESOURCE_EXHAUSTED") ||
        errorMessage.includes("429") ||
        errorMessage === "QUOTA_EXHAUSTED"
      ) {
        errorMessage = "The AI service is currently experiencing high demand or quota limits. Please wait a few seconds and click Retry.";
      } else if (
        errorMessage.toLowerCase().includes("high demand") ||
        errorMessage.toLowerCase().includes("spikes in demand") ||
        errorMessage.toLowerCase().includes("overloaded") ||
        errorMessage.toLowerCase().includes("temporary") ||
        errorMessage.toLowerCase().includes("timed out") ||
        errorMessage.toLowerCase().includes("timeout")
      ) {
        errorMessage = "The AI server is experiencing temporary traffic or took too long to respond. Please click Retry below.";
      } else if (
        errorMessage.includes("Generative Language API has not been used") ||
        errorMessage.includes("PERMISSION_DENIED") ||
        errorMessage === "API_DISABLED"
      ) {
        errorMessage = "The AI service permission check failed on the server. Please verify the server API configuration and try again.";
      } else if (
        errorMessage.includes("API key not valid") ||
        errorMessage === "API_KEY_INVALID_ERROR"
      ) {
        errorMessage = "The configured server API key could not be validated. Please check Settings > Secrets and try again.";
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryItem = (item: HistoryItem) => {
    if (item.formData) {
      setFormData(item.formData);
    }
    setCurrentHistoryId(item.id);

    let targetMode: AppMode | null = null;
    if (item.type === AppMode.SUMMARY) {
      setSummaryContent(item.content);
      targetMode = AppMode.SUMMARY;
      setMode(AppMode.SUMMARY);
    } else if (item.type === AppMode.ESSAY || item.type === AppMode.HOMEWORK) {
      setHomeworkContent(item.content);
      targetMode = AppMode.HOMEWORK;
      setMode(AppMode.HOMEWORK);
    } else if (item.type === AppMode.QUIZ) {
      const rawQuestions = Array.isArray(item.content)
        ? item.content
        : Array.isArray(item.content?.questions)
        ? item.content.questions
        : [];
      setQuizData(rawQuestions.length > 0 ? rawQuestions : null);
      setExistingQuizScore(item.score);
      targetMode = AppMode.QUIZ;
      setMode(AppMode.QUIZ);
    } else if (item.type === AppMode.TUTOR) {
      targetMode = AppMode.TUTOR;
      setMode(AppMode.TUTOR);
    }

    if (targetMode) {
      syncBrowserUrl(targetMode, {
        sessionId: item.id,
        isAuthenticated: Boolean(user),
      });
    }
  };

  const handleShareHistoryItem = async (
    e: React.MouseEvent,
    item: HistoryItem,
  ) => {
    e.stopPropagation();

    try {
      let shareId = "";
      // 1. Try Firestore direct save first
      try {
        const uid = user ? user.uid : "guest";
        shareId = await createSharedContent(item.type, item.title, item.content, uid);
      } catch (fsErr) {
        console.warn("Firestore share failed, attempting server API fallback:", fsErr);
      }

      // 2. Fallback to server API if Firestore failed to return shareId
      if (!shareId) {
        try {
          const response = await fetch("/api/auth/share", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: item.type,
              title: item.title,
              subtitle: item.subtitle,
              content: item.content,
            }),
          });

          if (response.ok) {
            const rawText = await response.text();
            const data = rawText && rawText.trim() ? JSON.parse(rawText) : {};
            if (data.id) {
              shareId = data.id;
            }
          }
        } catch (apiErr) {
          console.error("API share fallback failed:", apiErr);
        }
      }

      if (!shareId) {
        throw new Error("Could not register shared content ID on server or database.");
      }

      // 3. Open Success Modal!
      setShareSuccessModal({
        isOpen: true,
        shareId: shareId,
        title: item.title,
        type: item.type,
      });

      // 4. Fallback or additional standard native share options
      const shareUrl = `${window.location.origin}/share/${shareId}`;
      let text = `${item.title} (${item.type})\n\n`;

      if (item.type === AppMode.QUIZ) {
        const qData = item.content as QuizQuestion[];
        qData.forEach((q, i) => {
          text += `Q${i + 1}: ${q.question}\n`;
          q.options.forEach((opt, j) => {
            text += `   ${String.fromCharCode(65 + j)}) ${opt}\n`;
          });
          text += "\n";
        });
        if (item.score !== undefined) {
          text += `I scored ${item.score}/${qData.length}!\n`;
        }
      } else if (typeof item.content === "string") {
        text += item.content;
      }

      text += `\nView here: ${shareUrl}\n\nGenerated by SJ Tutor AI`;

      if (navigator.share) {
        try {
          await navigator.share({
            title: item.title,
            text: text,
            url: shareUrl,
          });
        } catch {
          // User closed sharing sheet or unsupported context
        }
      } else {
        try {
          await navigator.clipboard.writeText(shareUrl);
        } catch {
          console.warn("Clipboard copy blocked or unsupported, user can copy from modal");
        }
      }
    } catch (err: any) {
      console.error(err);
      triggerToast("Sharing failed.", err.message || "An unexpected sharing error occurred.", "Important Alerts");
    }
  };

  const handleLogout = async () => {
    isLoggingOutRef.current = true;

    if (unsubProfileSnapshotRef.current) {
      unsubProfileSnapshotRef.current();
      unsubProfileSnapshotRef.current = null;
    }

    setShowUserDropdown(false);
    setShowDevicesModal(false);
    setShowNotifDropdown(false);

    const currentUid = user?.uid || userProfile?.uid || auth.currentUser?.uid;
    localStorage.removeItem("sjtutor_authenticated_user");
    localStorage.removeItem("sjtutor_active_user");
    localStorage.removeItem("sjtutor_device_login_time");
    localStorage.removeItem("sjtutor_active_chat_state");
    localStorage.removeItem("sjtutor_active_group_id");
    localStorage.removeItem("sjtutor_autosave_mode");

    if (currentUid) {
      SecurityPinService.clearTwoStepVerified(currentUid);
      SecurityPinService.lockSession(currentUid);
      localStorage.removeItem(`sjtutor_pin_session_unlocked_${currentUid}`);
      localStorage.removeItem(`sjtutor_2step_verified_${currentUid}`);
    }

    SettingsService.scrubLegacyGlobalSecrets();

    clearStudentIdentity();
    setUser(null);
    setUserProfile(initialProfileState);
    setIsTwoStepVerified(true);
    setIsPinSessionUnlocked(true);
    setMode(AppMode.DASHBOARD);
    setDashboardView("OVERVIEW");
    setSummaryContent("");
    setHomeworkContent("");
    setHomeworkFiles([]);
    setQuizData(null);
    setExistingQuizScore(undefined);
    setIsViewingShared(false);
    setSharedContent(null);
    setPublicShareId(null);
    setShowAuthModal(false);
    setShowPremiumModal(false);
    setShowDashboardTransition(false);
    setActiveDailyTaskId(null);

    syncBrowserUrl(AppMode.DASHBOARD, { replace: true, isAuthenticated: false });
    window.scrollTo({ top: 0, behavior: "auto" });
    window.dispatchEvent(new Event("sjtutor_auth_changed"));

    if (currentUid) {
      try {
        const currentDeviceId = getCurrentDeviceId();
        DeviceService.logoutDevice(currentUid, currentDeviceId).catch((e) => {
          console.warn("Notice revoking device session:", e);
        });
      } catch (err) {
        console.warn("Device service notice:", err);
      }
    }

    try {
      await signOut(auth);
    } catch (error) {
      console.warn("Firebase signOut notice:", error);
    } finally {
      localStorage.removeItem("sjtutor_authenticated_user");
      localStorage.removeItem("sjtutor_active_user");
      localStorage.removeItem("sjtutor_autosave_mode");
      setTimeout(() => {
        isLoggingOutRef.current = false;
      }, 800);
    }

    syncBrowserUrl(AppMode.DASHBOARD, { replace: true, isAuthenticated: false });
    triggerToast("Logged Out Successfully", "You have been signed out from SJ Tutor AI.", "Important Alerts");
  };

  const handleLogoutAllDevices = async () => {
    isLoggingOutRef.current = true;

    if (unsubProfileSnapshotRef.current) {
      unsubProfileSnapshotRef.current();
      unsubProfileSnapshotRef.current = null;
    }

    setShowUserDropdown(false);
    setShowDevicesModal(false);
    setShowNotifDropdown(false);

    const currentUid = user?.uid || userProfile?.uid || auth.currentUser?.uid;
    localStorage.removeItem("sjtutor_authenticated_user");
    localStorage.removeItem("sjtutor_active_user");
    localStorage.removeItem("sjtutor_device_login_time");
    localStorage.removeItem("sjtutor_active_chat_state");
    localStorage.removeItem("sjtutor_active_group_id");
    localStorage.removeItem("sjtutor_autosave_mode");

    if (currentUid) {
      SecurityPinService.clearTwoStepVerified(currentUid);
      SecurityPinService.lockSession(currentUid);
      localStorage.removeItem(`sjtutor_pin_session_unlocked_${currentUid}`);
      localStorage.removeItem(`sjtutor_2step_verified_${currentUid}`);
    }

    SettingsService.scrubLegacyGlobalSecrets();

    clearStudentIdentity();
    setUser(null);
    setUserProfile(initialProfileState);
    setIsTwoStepVerified(true);
    setIsPinSessionUnlocked(true);
    setMode(AppMode.DASHBOARD);
    setDashboardView("OVERVIEW");
    setSummaryContent("");
    setHomeworkContent("");
    setHomeworkFiles([]);
    setQuizData(null);
    setExistingQuizScore(undefined);
    setIsViewingShared(false);
    setSharedContent(null);
    setPublicShareId(null);
    setShowAuthModal(false);
    setShowPremiumModal(false);
    setShowDashboardTransition(false);
    setActiveDailyTaskId(null);

    syncBrowserUrl(AppMode.DASHBOARD, { replace: true, isAuthenticated: false });
    window.scrollTo({ top: 0, behavior: "auto" });
    window.dispatchEvent(new Event("sjtutor_auth_changed"));

    if (currentUid) {
      try {
        await DeviceService.logoutAllDevices(currentUid);
      } catch (err) {
        console.warn("Revoke all devices notice:", err);
      }
    }

    try {
      await signOut(auth);
    } catch (error) {
      console.warn("Firebase signOut notice:", error);
    } finally {
      localStorage.removeItem("sjtutor_authenticated_user");
      localStorage.removeItem("sjtutor_active_user");
      localStorage.removeItem("sjtutor_autosave_mode");
      setTimeout(() => {
        isLoggingOutRef.current = false;
      }, 800);
    }

    syncBrowserUrl(AppMode.DASHBOARD, { replace: true, isAuthenticated: false });
    triggerToast("Logged Out Successfully", "You have been logged out from all devices.", "Important Alerts");
  };

  const navItems = [
    { id: AppMode.DASHBOARD, label: "Dashboard", icon: LayoutDashboard },
    { id: AppMode.ID_CARD, label: "Student ID Card", icon: CreditCard },
    { id: AppMode.GROUPS, label: "Study Groups", icon: Users },
    { id: AppMode.FRIENDS, label: "Friends", icon: UserPlus, badge: incomingFriendRequestsCount },
    { id: AppMode.SUMMARY, label: "Instant Summary", icon: FileText },
    { id: AppMode.QUIZ, label: "Quiz Creator", icon: BrainCircuit },
    { id: AppMode.HOMEWORK, label: "Homework Solver", icon: BookOpen },
    { id: AppMode.TUTOR, label: "AI Tutor Sessions", icon: MessageCircle },
    { id: AppMode.NOTES, label: "Notes & Schedule", icon: Calendar },
    { id: AppMode.TIMER, label: "Study Timer", icon: Clock },
    { id: AppMode.REWARDS, label: "Rewards Store", icon: ShoppingBagCoinIcon },
    { id: AppMode.PLUGIN, label: "AI Plugin", icon: Blocks },
    { id: AppMode.SETTINGS, label: "Settings", icon: Settings },
  ];

  const handleTutorialClose = () => {
    setShowTutorial(false);
    setHasSeenTutorial(true);
    localStorage.setItem("hasSeenTutorial", "true");
  };

  const renderDashboard = () => {
    const getSingularName = (view: AppMode) => {
      switch (view) {
        case AppMode.SUMMARY:
          return "Summary";
        case AppMode.QUIZ:
          return "Quiz";
        case AppMode.HOMEWORK:
          return "Homework";
        case AppMode.TUTOR:
          return "Chat";
        default:
          return "Item";
      }
    };

    const noteCount = (() => {
      try {
        const key = user ? `notes_${user.uid}` : "notes_guest";
        const saved = localStorage.getItem(key);
        return saved ? JSON.parse(saved).length : 0;
      } catch {
        return 0;
      }
    })();

    const stats = {
      summaries: history.filter((h) => h.type === AppMode.SUMMARY).length,
      essays: history.filter((h) => h.type === AppMode.ESSAY).length,
      quizzes: history.filter((h) => h.type === AppMode.QUIZ).length,
      homeworks: history.filter((h) => h.type === AppMode.HOMEWORK).length,
      chats: history.filter((h) => h.type === AppMode.TUTOR).length,
    };

    const dashboardCards = [
      {
        id: AppMode.GROUPS,
        label: "Study Groups",
        count: null,
        icon: Users,
        color: "text-blue-600 dark:text-blue-400",
        bg: "bg-blue-50 dark:bg-blue-950/50",
      },
      {
        id: AppMode.FRIENDS,
        label: "Friends & Chat",
        count: incomingFriendRequestsCount > 0 ? incomingFriendRequestsCount : null,
        icon: UserPlus,
        color: "text-amber-600 dark:text-amber-400",
        bg: "bg-amber-50 dark:bg-amber-950/50",
      },
      {
        id: AppMode.ID_CARD,
        label: "My ID Card",
        count: null,
        icon: CreditCard,
        color: "text-violet-600 dark:text-violet-400",
        bg: "bg-violet-50 dark:bg-violet-950/50",
      },
      {
        id: AppMode.SUMMARY,
        label: "Summaries",
        count: stats.summaries,
        icon: FileText,
        color: "text-blue-600 dark:text-blue-400",
        bg: "bg-blue-50 dark:bg-blue-950/50",
      },
      {
        id: AppMode.QUIZ,
        label: "Quizzes",
        count: stats.quizzes,
        icon: BrainCircuit,
        color: "text-violet-600 dark:text-violet-400",
        bg: "bg-violet-50 dark:bg-violet-950/50",
      },
      {
        id: AppMode.HOMEWORK,
        label: "Homework Solutions",
        count: stats.homeworks + stats.essays,
        icon: BookOpen,
        color: "text-indigo-600 dark:text-indigo-400",
        bg: "bg-indigo-50 dark:bg-indigo-950/50",
      },
      {
        id: AppMode.TUTOR,
        label: "AI Tutor Sessions",
        count: stats.chats,
        icon: MessageCircle,
        color: "text-blue-600 dark:text-blue-400",
        bg: "bg-blue-50 dark:bg-blue-950/50",
      },
      {
        id: AppMode.NOTIFICATIONS,
        label: "Notifications",
        count: unreadCount,
        icon: Bell,
        color: "text-violet-600 dark:text-violet-400",
        bg: "bg-violet-50 dark:bg-violet-950/50",
      },
      {
        id: AppMode.NOTES,
        label: "Notes",
        count: noteCount,
        icon: Calendar,
        color: "text-sky-600 dark:text-sky-400",
        bg: "bg-sky-50 dark:bg-sky-950/50",
      },
    ];

    if (dashboardView !== "OVERVIEW") {
      const baseFiltered = history.filter((h) => 
        h.type === dashboardView || 
        (dashboardView === AppMode.HOMEWORK && h.type === AppMode.ESSAY)
      );
      const filteredHistory = baseFiltered.filter((h) => 
        h.title.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
        h.subtitle.toLowerCase().includes(historySearchQuery.toLowerCase())
      );
      const categoryLabel =
        dashboardCards.find((c) => c.id === dashboardView)?.label || "History";

      return (
        <div className="relative z-10 animate-in fade-in slide-in-from-right-8 duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]">
          <button
            onClick={() => {
              setDashboardView("OVERVIEW");
              setHistorySearchQuery("");
            }}
            className="flex items-center text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 mb-6 transition-all hover:-translate-x-1 group text-sm"
          >
            <div className="w-7 h-7 rounded-full bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center mr-2 border border-slate-100 dark:border-slate-700 group-hover:border-primary-200 transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" />
            </div>
            <span className="font-medium">Back to Dashboard</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Clock className="w-6 h-6 text-primary-400" />
              {categoryLabel} History
            </h3>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              {/* Delete All Button */}
              {baseFiltered.length > 0 && (
                <button
                  onClick={async () => {
                    const itemsToDelete = baseFiltered.map(item => item.id);
                    const updatedHistory = history.filter(h => !itemsToDelete.includes(h.id));
                    
                    setHistory(updatedHistory);
                    const currentUid = user ? user.uid : "guest";
                    safeLocalStorageSet(`history_${currentUid}`, JSON.stringify(updatedHistory));
                    if (currentHistoryId && itemsToDelete.includes(currentHistoryId)) {
                      setCurrentHistoryId(null);
                    }
                    
                    // Delete each item from Firestore, offline cache, and tombstone list
                    await Promise.all(itemsToDelete.map(id => deleteHistoryItemFromFirestore(currentUid, id))).catch(console.error);
                    triggerToast("History Cleared 🗑️", `All ${categoryLabel.toLowerCase()} history was deleted.`, "Study & Quizzes");
                  }}
                  className="flex items-center px-4 py-2 text-sm font-medium text-rose-600 bg-rose-50 dark:bg-rose-900/20 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors shrink-0 cursor-pointer"
                  title={`Delete all ${categoryLabel.toLowerCase()}`}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Clear All
                </button>
              )}

              {/* Premium Search Bar */}
              {baseFiltered.length > 0 && (
                <div className="relative w-full sm:max-w-xs group">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 group-focus-within:text-primary-500 transition-colors">
                    <Search className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    placeholder={`Search ${categoryLabel.toLowerCase()}...`}
                    value={historySearchQuery}
                    onChange={(e) => setHistorySearchQuery(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 bg-white/70 dark:bg-slate-800/70 backdrop-blur-md rounded-xl border border-slate-200/60 dark:border-slate-700/60 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10 text-xs font-semibold text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 transition-all outline-none"
                  />
                  <AnimatePresence>
                    {historySearchQuery && (
                      <motion.button
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        onClick={() => setHistorySearchQuery("")}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5 bg-slate-100 dark:bg-slate-700 rounded-full p-0.5" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          {baseFiltered.length === 0 ? (
            <div className="text-center py-20 bg-white/60 dark:bg-slate-800/60 backdrop-blur-md rounded-xl border border-slate-200/60 dark:border-slate-700 border-dashed animate-in zoom-in duration-500">
              <div className="w-16 h-16 bg-primary-50 dark:bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4 border border-primary-100 dark:border-slate-600 p-1">
                <Logo className="w-full h-full" iconOnly noBorder />
              </div>
              <p className="text-slate-500 dark:text-slate-400 font-medium mb-5 text-sm">
                No {categoryLabel.toLowerCase()} found yet.
              </p>

              <button
                onClick={() => {
                  setSummaryContent("");
                  setHomeworkContent("");
                  setHomeworkFiles([]);
                  setQuizData(null);
                  setExistingQuizScore(undefined);
                  setCurrentHistoryId(null);
                  setError(null);
                  const settings = SettingsService.getSettings();
                  const preferredGrade = (settings.learning.grade || "").trim();
                  setFormData({
                    ...INITIAL_FORM_DATA,
                    language:
                      settings.learning.language || INITIAL_FORM_DATA.language,
                    gradeClass:
                      (preferredGrade && preferredGrade.toLowerCase() !== "none"
                        ? preferredGrade
                        : userProfile.grade) || INITIAL_FORM_DATA.gradeClass,
                  });
                  setMode(dashboardView as AppMode);
                  setDashboardView("OVERVIEW");
                }}
                className="inline-flex items-center px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium transition-colors shadow-lg shadow-primary-500/20 text-sm"
              >
                <Plus className="w-4 h-4 mr-2" />
                Create New {getSingularName(dashboardView as AppMode)}
              </button>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-center py-16 bg-white/40 dark:bg-slate-800/40 backdrop-blur-md rounded-xl border border-slate-200/60 dark:border-slate-700 p-8 animate-in fade-in zoom-in-95 duration-300">
              <Search className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-slate-500 dark:text-slate-400 font-medium text-sm">
                No history entries match &quot;{historySearchQuery}&quot;
              </p>
              <button
                onClick={() => setHistorySearchQuery("")}
                className="mt-3 text-xs text-primary-600 dark:text-primary-400 font-bold hover:underline"
              >
                Clear search filter
              </button>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredHistory.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm p-5 rounded-xl border border-slate-200/60 dark:border-slate-700 shadow-sm hover:shadow-md transition-all duration-300 flex justify-between items-center group cursor-pointer"
                  style={{ animationDelay: `${idx * 50}ms` }}
                  onClick={() => loadHistoryItem(item)}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-1 w-8 h-8 rounded-full flex items-center justify-center bg-primary-100 dark:bg-slate-700 text-primary-600 dark:text-primary-400`}
                    >
                      {item.type === AppMode.QUIZ ? (
                        <BrainCircuit className="w-4 h-4" />
                      ) : item.type === AppMode.SUMMARY ? (
                        <FileText className="w-4 h-4" />
                      ) : (item.type === AppMode.HOMEWORK || item.type === AppMode.ESSAY) ? (
                        <BookOpen className="w-4 h-4" />
                      ) : (
                        <MessageCircle className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-800 dark:text-white mb-0.5 group-hover:text-primary-700 dark:group-hover:text-primary-400 transition-colors">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3">
                        <span className="font-medium bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded">
                          {item.subtitle}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.timestamp).toLocaleDateString()}
                        </span>
                        {item.type === AppMode.QUIZ &&
                          item.score !== undefined && (
                            <span className="flex items-center gap-1 text-primary-600 font-bold bg-primary-50 dark:bg-slate-900 px-2 py-0.5 rounded-full">
                              Score: {item.score}
                            </span>
                          )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 relative z-20">
                    <button
                      onClick={(e) => {
                        console.log("[SHARE AUDIT] Share history item button click event captured directly in onClick handler! Item:", item);
                        handleShareHistoryItem(e, item);
                      }}
                      className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-700 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:bg-primary-50 hover:text-primary-600 relative z-20 pointer-events-auto"
                      title="Share"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        const updatedHistory = history.filter(h => h.id !== item.id);
                        setHistory(updatedHistory);
                        const currentUid = user ? user.uid : "guest";
                        safeLocalStorageSet(`history_${currentUid}`, JSON.stringify(updatedHistory));
                        if (currentHistoryId === item.id) {
                          setCurrentHistoryId(null);
                        }
                        await deleteHistoryItemFromFirestore(currentUid, item.id);
                        triggerToast("Item Deleted 🗑️", `"${item.title}" was removed from history.`, "Study & Quizzes");
                      }}
                      className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-700 flex items-center justify-center opacity-80 hover:opacity-100 transition-all hover:bg-rose-50 hover:text-rose-600 relative z-20 pointer-events-auto cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-700 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0">
                      <Eye className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (dashboardView === "OVERVIEW" && historyLoadedUid === "none") {
      return <DashboardSkeleton />;
    }

    return (
      <div className="w-full pb-6">
        {/* Clean Light Student Dashboard Greeting Header */}
        <div
          className="mb-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-[0_6px_28px_-6px_rgba(37,99,235,0.08)] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Welcome Back, {userProfile.displayName || userProfile.name || "Student"}!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Track your study streak, daily learning goals, subject mastery, and recent sessions.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigateToMode(AppMode.TUTOR)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask AI Tutor</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToMode(AppMode.QUIZ)}
              className="px-4 py-2.5 rounded-xl bg-[#F1F5F9] dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Practice Quiz
            </button>
          </div>
        </div>

        <TrialBannerCard 
          userProfile={userProfile} 
          uid={user?.uid} 
          onOpenUpgrade={openPremiumModal} 
        />

        {user && !userProfile.twoFactorPassword && !dismissed2faReminder && (
          <SecurityPasswordReminderCard
            onSetupClick={() => navigateToPrivacySettings(true)}
            onDismiss={() => {
              setDismissed2faReminder(true);
              if (user) {
                localStorage.setItem(`dismissed_2fa_reminder_${user.uid}`, "true");
              }
            }}
          />
        )}

        {/* Animated Study Streak, Daily Study Goals, Subject Progress Cards & Charts */}
        <StudentDashboardCharts
          history={history}
          userProfile={userProfile}
          userId={user?.uid || null}
          onNavigateMode={navigateToMode}
          onQuickSubjectStudy={(subj, targetMode, chapter, difficulty, taskId) => {
            setActiveDailyTaskId(taskId || null);
            setFormData((prev) => ({
              ...prev,
              subject: subj,
              ...(chapter ? { chapterName: chapter } : {}),
              ...(difficulty ? { difficulty } : {}),
            }));
            navigateToMode(targetMode);
          }}
        />

        {/* Workspace Modules Grid */}
        <div className="bg-[#F1F5F9]/80 dark:bg-slate-900/50 rounded-2xl border border-slate-200/70 dark:border-slate-800 p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Study Modules &amp; Tools
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {dashboardCards.map((card, idx) => (
              <motion.button
                key={card.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  delay: idx * 0.04,
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileHover={{ y: -3, transition: { duration: 0.2 } }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  if (card.id === AppMode.ID_CARD && !user) {
                    setShowAuthModal(true);
                    return;
                  }

                  if (mainScrollRef.current) {
                    mainScrollRef.current.scrollTop = 0;
                  }
                  if (card.id === AppMode.NOTES) {
                    setMode(AppMode.NOTES);
                  } else if (card.id === AppMode.GROUPS) {
                    setMode(AppMode.GROUPS);
                  } else if (card.id === AppMode.FRIENDS) {
                    setMode(AppMode.FRIENDS);
                  } else if (card.id === AppMode.ID_CARD) {
                    setMode(AppMode.ID_CARD);
                  } else if (card.id === AppMode.NOTIFICATIONS) {
                    setMode(AppMode.NOTIFICATIONS);
                  } else if (card.id === AppMode.TUTOR) {
                    navigateToMode(AppMode.TUTOR);
                  } else {
                    setDashboardView(card.id as any);
                  }
                }}
                className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-all hover:shadow-[0_10px_30px_-8px_rgba(37,99,235,0.16)] text-left group bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden cursor-pointer"
              >
                <div
                  className={`absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity ${card.color}`}
                >
                  <card.icon className="w-16 h-16" />
                </div>
                <div className="flex justify-between items-start mb-3 relative z-10">
                  <div
                    className={`p-2.5 rounded-xl shadow-xs ${card.color} ${card.bg}`}
                  >
                    <card.icon className="w-5 h-5" />
                  </div>
                  {card.count !== null && (
                    historyLoadedUid === "none" ? (
                      <div className="h-6 w-10 bg-slate-100 dark:bg-slate-700 rounded animate-pulse" />
                    ) : (
                      <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                        {card.count}
                      </span>
                    )
                  )}
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-1 relative z-10">
                  {card.label}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1 relative z-10">
                  Open Module <ChevronRight className="w-3 h-3" />
                </p>
              </motion.button>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-[0_6px_28px_-6px_rgba(15,23,42,0.06)] border border-slate-200/80 dark:border-slate-800 p-6">
          <h3 className="font-bold text-slate-900 dark:text-white mb-4">
            Quick Actions
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              onClick={() => navigateToMode(AppMode.SUMMARY)}
              className="p-4 bg-[#F1F5F9]/80 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-700 dark:hover:text-blue-300 rounded-xl text-sm font-semibold transition-all text-slate-700 dark:text-slate-200 flex flex-col items-center gap-2 border border-slate-200/70 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-800 cursor-pointer"
            >
              <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              New Summary
            </button>
            <button
              onClick={() => navigateToMode(AppMode.HOMEWORK)}
              className="p-4 bg-[#F1F5F9]/80 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-xl text-sm font-semibold transition-all text-slate-700 dark:text-slate-200 flex flex-col items-center gap-2 border border-slate-200/70 dark:border-slate-700 hover:border-indigo-200 dark:hover:border-indigo-800 cursor-pointer"
            >
              <BookOpen className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              Homework Solver
            </button>
            <button
              onClick={() => navigateToMode(AppMode.QUIZ)}
              className="p-4 bg-[#F1F5F9]/80 dark:bg-slate-800/60 hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-700 dark:hover:text-violet-300 rounded-xl text-sm font-semibold transition-all text-slate-700 dark:text-slate-200 flex flex-col items-center gap-2 border border-slate-200/70 dark:border-slate-700 hover:border-violet-200 dark:hover:border-violet-800 cursor-pointer"
            >
              <BrainCircuit className="w-6 h-6 text-violet-600 dark:text-violet-400" />
              New Quiz
            </button>
            <button
              onClick={() => navigateToMode(AppMode.TUTOR)}
              className="p-4 bg-[#F1F5F9]/80 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-700 dark:hover:text-blue-300 rounded-xl text-sm font-semibold transition-all text-slate-700 dark:text-slate-200 flex flex-col items-center gap-2 border border-slate-200/70 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-800 cursor-pointer"
            >
              <MessageCircle className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              Ask Tutor
            </button>
          </div>
        </div>

        {/* Recent Study History */}
        {history.length > 0 && (
          <div className="mt-6 bg-white dark:bg-slate-900 rounded-2xl shadow-[0_6px_28px_-6px_rgba(15,23,42,0.06)] border border-slate-200/80 dark:border-slate-800 p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                Recent Study History
              </h3>
              <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold font-mono tabular-nums bg-[#F1F5F9] dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200/70 dark:border-slate-700">
                {history.length} items
              </span>
            </div>
            <div className="grid gap-3">
              {history.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  onClick={() => loadHistoryItem(item)}
                  className="bg-[#F8FAFC] dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200/75 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-white dark:hover:bg-slate-800 shadow-xs hover:shadow-md transition-all duration-300 flex justify-between items-center group cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="mt-1 w-8 h-8 rounded-full flex items-center justify-center bg-blue-50 dark:bg-slate-700 text-blue-600 dark:text-blue-400"
                    >
                      {item.type === AppMode.QUIZ ? (
                        <BrainCircuit className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                      ) : item.type === AppMode.SUMMARY ? (
                        <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      ) : (item.type === AppMode.HOMEWORK || item.type === AppMode.ESSAY) ? (
                        <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <MessageCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 mt-1">
                        <span className="font-medium bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          {getSingularName(item.type)}
                        </span>
                        <span className="flex items-center gap-1 text-slate-400">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(item.timestamp).toLocaleDateString()}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        const updatedHistory = history.filter(h => h.id !== item.id);
                        setHistory(updatedHistory);
                        const currentUid = user ? user.uid : "guest";
                        safeLocalStorageSet(`history_${currentUid}`, JSON.stringify(updatedHistory));
                        if (currentHistoryId === item.id) {
                          setCurrentHistoryId(null);
                        }
                        await deleteHistoryItemFromFirestore(currentUid, item.id);
                        triggerToast("Item Deleted 🗑️", `"${item.title}" was removed from history.`, "Study & Quizzes");
                      }}
                      className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-600 rounded-lg transition opacity-80 hover:opacity-100 relative z-20 pointer-events-auto cursor-pointer"
                      title="Delete study history item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="w-7 h-7 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center border border-slate-200/80 dark:border-slate-700 shadow-xs opacity-70 group-hover:opacity-100 group-hover:text-blue-600 transition-all">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const handleAddSharedToMyList = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    if (!sharedContent) return;

    const newItem: HistoryItem = {
      id: `shared-${sharedContent.shareId || sharedContent.id || "content"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: sharedContent.type,
      title: sharedContent.title,
      subtitle: sharedContent.subtitle || `${sharedContent.type} Shared with you`,
      timestamp: Date.now(),
      content: sharedContent.content,
    };

    const success = await saveHistoryItemToFirestore(user.uid, newItem);
    if (success) {
      setHistory(prev => [newItem, ...prev.filter((h) => h.id !== newItem.id)]);
      setIsAddedSharedContent(true);
      triggerToast("Added to List! 📂", "Successfully added to your Study History & Dashboard List!", "Important Alerts");
    } else {
      triggerToast("Save Failed", "Please make sure you are signed in and online.", "Important Alerts");
    }
  };

  const renderContent = () => {
    if (quizNotFoundError) {
      return (
        <div className="w-full min-w-0 max-w-3xl mx-auto mt-20 text-center animate-in fade-in zoom-in-95 duration-500">
          <div className="bg-white dark:bg-slate-800 p-10 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-700">
            <div className="text-6xl mb-6 flex justify-center">
              <span role="img" aria-label="sad">😢</span>
            </div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white mb-4">Quiz Not Found</h2>
            <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-md mx-auto">
              The quiz you are looking for doesn&apos;t exist, has been removed, or the link is incorrect.
            </p>
            <button
              onClick={() => {
                setQuizNotFoundError(false);
                setMode(AppMode.DASHBOARD);
                window.history.pushState({}, document.title, "/");
              }}
              className="px-8 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold shadow-lg transition active:scale-95"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      );
    }
    if (loading) return <LoadingState mode={mode} />;

    switch (mode) {
      case AppMode.DASHBOARD:
        return renderDashboard();

      case AppMode.ID_CARD:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <IdCardView
              userProfile={userProfile}
              email={user?.email || "Guest User"}
            />
          </div>
        );

      case AppMode.TIMER:
        return null; // Rendered persistently outside switch to prevent unmounting and losing timer state

      case AppMode.SUMMARY:
        if (summaryContent) {
          return (
            <ResultsView
              title={formData.chapterName}
              content={summaryContent}
              type="Summary"
              subject={formData.subject}
              chapterName={formData.chapterName}
              isLoading={false}
              onBack={() => {
                setSummaryContent("");
                setCurrentHistoryId(null);
                setIsViewingShared(false);
                setSharedContent(null);
              }}
              isViewingShared={isViewingShared}
              onAddToMyList={handleAddSharedToMyList}
              isAddedToList={isAddedSharedContent}
              onSharePublicLink={async (type, title, content) => {
                const classSlug = sanitizeSlug(formData.gradeClass || "general");
                const subjectSlug = sanitizeSlug(formData.subject || "general");
                const chapterSlug = sanitizeSlug(formData.chapterName || type.toLowerCase());                                
                const prefixMap: Record<string, string> = {
                  "Summary": "summary",
                  "Homework Solution": "homework",
                  "Notes": "notes",
                  "Interactive Quiz": "quiz",
                  "Tutor Chat": "tutor"
                };
                const mappedType = prefixMap[type] || type.toLowerCase();
                const customId = `${mappedType}_${classSlug}_${subjectSlug}_${chapterSlug}`;
                const customUrl = `${window.location.origin}/${mappedType}/${classSlug}/${subjectSlug}/${chapterSlug}`;
                const customMessage = `🎓 SJ Tutor AI - ${title} 🎓\nClass: ${formData.gradeClass || "General"}\nSubject: ${formData.subject || "General"}\n\nReview this study content here:`;
                await handleSharePublicLink(type, title, content, customId, customUrl, customMessage);
              }}
            />
          );
        }
        return (
          <div className="w-full min-w-0 max-w-4xl mx-auto pb-24 sm:pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <InputForm
              data={formData}
              mode={AppMode.SUMMARY}
              onChange={handleFormChange}
              onFillSample={handleFillSample}
              disabled={loading}
              lockGradeClass={!userProfile.planType || userProfile.planType === 'Free'}
              userProfile={userProfile}
              onOpenUpgrade={openPremiumModal}
            />
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-4 rounded-xl mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-error-shake border border-red-100 dark:border-red-900/50">
                <div className="flex items-start sm:items-center gap-2 min-w-0">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <p className="text-sm font-medium break-words">{error}</p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGenerate}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shrink-0 self-end sm:self-auto transition flex items-center gap-1 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            )}
            <motion.button
              type="button"
              disabled={loading}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleGenerate}
              className="btn-glow-border w-full py-4 bg-gradient-to-r from-primary-500 via-indigo-600 to-primary-700 hover:from-primary-600 hover:via-indigo-500 hover:to-primary-800 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 group disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-5 h-5 group-hover:rotate-12 transition-transform duration-300" />
              <span>Generate Summary</span>
            </motion.button>
          </div>
        );

      case AppMode.HOMEWORK:
        if (homeworkContent) {
          return (
            <ResultsView
              title={formData.chapterName}
              content={homeworkContent}
              type="Homework Solution"
              subject={formData.subject}
              chapterName={formData.chapterName}
              isLoading={false}
              onBack={() => {
                setHomeworkContent("");
                setHomeworkFiles([]);
                setCurrentHistoryId(null);
                setIsViewingShared(false);
                setSharedContent(null);
              }}
              isViewingShared={isViewingShared}
              onAddToMyList={handleAddSharedToMyList}
              isAddedToList={isAddedSharedContent}
              onSharePublicLink={async (type, title, content) => {
                const classSlug = sanitizeSlug(formData.gradeClass || "general");
                const subjectSlug = sanitizeSlug(formData.subject || "general");
                const chapterSlug = sanitizeSlug(formData.chapterName || type.toLowerCase());                                
                const prefixMap: Record<string, string> = {
                  "Summary": "summary",
                  "Homework Solution": "homework",
                  "Notes": "notes",
                  "Interactive Quiz": "quiz",
                  "Tutor Chat": "tutor"
                };
                const mappedType = prefixMap[type] || type.toLowerCase();
                const customId = `${mappedType}_${classSlug}_${subjectSlug}_${chapterSlug}`;
                const customUrl = `${window.location.origin}/${mappedType}/${classSlug}/${subjectSlug}/${chapterSlug}`;
                const customMessage = `🎓 SJ Tutor AI - ${title} 🎓\nClass: ${formData.gradeClass || "General"}\nSubject: ${formData.subject || "General"}\n\nReview this study content here:`;
                await handleSharePublicLink(type, title, content, customId, customUrl, customMessage);
              }}
            />
          );
        }
        return (
          <div className="w-full min-w-0 max-w-4xl mx-auto pb-24 sm:pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <InputForm
              data={formData}
              mode={AppMode.HOMEWORK}
              onChange={handleFormChange}
              onFillSample={handleFillSample}
              disabled={loading}
              lockGradeClass={!userProfile.planType || userProfile.planType === 'Free'}
              userProfile={userProfile}
              onOpenUpgrade={openPremiumModal}
              onFilesUpload={setHomeworkFiles}
              homeworkFiles={homeworkFiles}
            />
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-4 rounded-xl mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-error-shake border border-red-100 dark:border-red-900/50">
                <div className="flex items-start sm:items-center gap-2 min-w-0">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <p className="text-sm font-medium break-words">{error}</p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGenerate}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shrink-0 self-end sm:self-auto transition flex items-center gap-1 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            )}
            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleGenerate}
              disabled={
                loading ||
                (!formData.subject &&
                  homeworkFiles.length === 0 &&
                  !formData.homeworkQuery)
              }
              className="btn-glow-border w-full py-4 bg-gradient-to-r from-primary-500 via-indigo-600 to-primary-700 hover:from-primary-600 hover:via-indigo-500 hover:to-primary-800 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 group disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-5 h-5 group-hover:rotate-12 transition-transform duration-300" />
              <span>Check My Homework</span>
            </motion.button>
          </div>
        );

      case AppMode.QUIZ:
        if (quizData) {
          return (
            <QuizView
              questions={quizData}
              subject={formData.subject}
              chapterName={formData.chapterName}
              gradeClass={formData.gradeClass || userProfile.grade}
              board={formData.board || userProfile.board}
              difficulty={formData.difficulty}
              userId={user?.uid || userProfile.uid}
              userDisplayName={
                userProfile.displayName || userProfile.fullName || userProfile.name || user?.displayName || undefined
              }
              activeDailyTaskId={activeDailyTaskId}
              onDailyTaskCompleted={() => setActiveDailyTaskId(null)}
              onReset={() => {
                setQuizData(null);
                setExistingQuizScore(undefined);
                setActiveDailyTaskId(null);
                setCurrentHistoryId(null);
                setIsViewingShared(false);
                setSharedContent(null);
              }}
              onComplete={handleQuizComplete}
              onSaveScore={async (finalScore) => {
                if (isViewingShared && sharedContent && user) {
                  const newItem: HistoryItem = {
                    id: createFirestoreHistoryId(user.uid),
                    type: AppMode.QUIZ,
                    title: sharedContent.title || formData.chapterName || "Shared Quiz",
                    subtitle: sharedContent.subtitle || `${formData.gradeClass || "General"} • ${formData.subject || "Quiz"}`,
                    timestamp: Date.now(),
                    content: quizData,
                    score: finalScore,
                    formData: { ...formData },
                  };
                  setHistory((prev) => [newItem, ...prev.filter((h) => h.id !== newItem.id)]);
                  await saveHistoryItemToFirestore(user.uid, newItem);
                } else if (currentHistoryId) {
                  const existingItem = history.find((item) => item.id === currentHistoryId);
                  if (existingItem) {
                    const updatedItem = { ...existingItem, score: finalScore };
                    setHistory((prev) =>
                      prev.map((item) => (item.id === currentHistoryId ? updatedItem : item)),
                    );
                    if (user) {
                      await saveHistoryItemToFirestore(user.uid, updatedItem);
                    }
                  }
                }
                triggerToast(
                  "Score Saved! 🎯",
                  `Your score (${finalScore}/${quizData.length}) has been saved to your dashboard.`,
                  "Quiz Updates",
                );
                setActiveDailyTaskId(null);
                setIsViewingShared(false);
                setSharedContent(null);
                setIsAddedSharedContent(false);
                navigateToMode(AppMode.DASHBOARD);
              }}
              existingScore={existingQuizScore}
              isViewingShared={isViewingShared}
              onAddToMyList={handleAddSharedToMyList}
              isAddedToList={isAddedSharedContent}
              onSharePublicLink={(type, title, content, customScore) => {
                const classSlug = sanitizeSlug(formData.gradeClass || "general");
                const subjectSlug = sanitizeSlug(formData.subject || "general");
                const chapterSlug = sanitizeSlug(formData.chapterName || "quiz");
                
                const customId = `quiz_${classSlug}_${subjectSlug}_${chapterSlug}`;
                const customUrl = `${window.location.origin}/quiz/${classSlug}/${subjectSlug}/${chapterSlug}`;
                
                const isQuizObj = content && typeof content === 'object' && 'questions' in content;
                const questionsArray = isQuizObj ? content.questions : (Array.isArray(content) ? content : []);
                const totalQ = questionsArray.length;
                const finalScore = isQuizObj && content.userScore !== undefined ? content.userScore : customScore;
                const scoreText = finalScore !== undefined ? ` Score: ${finalScore}/${totalQ} (${Math.round((finalScore / (totalQ || 1)) * 100)}%).` : '';
                const studentName = userProfile.fullName || userProfile.displayName || (user ? user.displayName : "") || "Student";
                const studentNameText = studentName ? ` Taken by ${studentName}.` : '';
                const quizTitleText = formData.chapterName ? `"${formData.chapterName}"` : title;
                const customMessage = `🎓 SJ Tutor AI - Quiz Results 🎓\nTitle: ${quizTitleText}\nClass: ${formData.gradeClass || "General"}\nSubject: ${formData.subject || "General"}${studentNameText}${scoreText}\n\nReview the questions, answers & student responses here:`;

                const enrichedContent = isQuizObj ? {
                  ...content,
                  submitterName: studentName,
                  submitterUid: user ? user.uid : undefined,
                  subject: formData.subject,
                  gradeClass: formData.gradeClass,
                  chapterName: formData.chapterName,
                } : {
                  questions: questionsArray,
                  userScore: customScore,
                  totalQuestions: totalQ,
                  percentage: totalQ > 0 && customScore !== undefined ? Math.round((customScore / totalQ) * 100) : undefined,
                  submitterName: studentName,
                  submitterUid: user ? user.uid : undefined,
                  subject: formData.subject,
                  gradeClass: formData.gradeClass,
                  chapterName: formData.chapterName,
                  completedAt: Date.now()
                };

                handleSharePublicLink(type, quizTitleText, enrichedContent, customId, customUrl, customMessage);
              }}
            />
          );
        }
        return (
          <div className="w-full min-w-0 max-w-4xl mx-auto pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <InputForm
              data={formData}
              mode={AppMode.QUIZ}
              onChange={handleFormChange}
              onFillSample={handleFillSample}
              disabled={loading}
              lockGradeClass={!userProfile.planType || userProfile.planType === 'Free'}
              userProfile={userProfile}
              onOpenUpgrade={openPremiumModal}
            />
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-4 rounded-xl mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-error-shake border border-red-100 dark:border-red-900/50">
                <div className="flex items-start sm:items-center gap-2 min-w-0">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <p className="text-sm font-medium break-words">{error}</p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGenerate}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shrink-0 self-end sm:self-auto transition flex items-center gap-1 shadow-sm"
                >
                  <BrainCircuit className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            )}
            <motion.button
              type="button"
              disabled={loading}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleGenerate}
              className="btn-glow-border w-full py-4 bg-gradient-to-r from-primary-500 via-indigo-600 to-primary-700 hover:from-primary-600 hover:via-indigo-500 hover:to-primary-800 text-white rounded-xl font-bold text-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 group disabled:opacity-60 cursor-pointer"
            >
              <BrainCircuit className="w-5 h-5 group-hover:rotate-12 group-hover:scale-110 transition-transform duration-300" />
              <span>Generate Quiz</span>
            </motion.button>
          </div>
        );

      case AppMode.TUTOR:
        return (
          <div className="w-full min-w-0 max-w-7xl mx-auto h-full min-h-0 flex-1 flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
            <TutorChat
              key="tutor_chat_instance"
              onDeductCredit={deductCredit}
              currentCredits={userProfile.credits}
              onSharePublicLink={async (type, title, content) => {
                const classSlug = sanitizeSlug(formData.gradeClass || "general");
                const subjectSlug = sanitizeSlug(formData.subject || "general");
                const chapterSlug = sanitizeSlug(formData.chapterName || type.toLowerCase());                                
                const prefixMap: Record<string, string> = {
                  "Summary": "summary",
                  "Homework Solution": "homework",
                  "Notes": "notes",
                  "Interactive Quiz": "quiz",
                  "Tutor Chat": "tutor"
                };
                const mappedType = prefixMap[type] || type.toLowerCase();
                const customId = `${mappedType}_${classSlug}_${subjectSlug}_${chapterSlug}`;
                const customUrl = `${window.location.origin}/${mappedType}/${classSlug}/${subjectSlug}/${chapterSlug}`;
                const customMessage = `🎓 SJ Tutor AI - ${title} 🎓\nClass: ${formData.gradeClass || "General"}\nSubject: ${formData.subject || "General"}\n\nReview this study content here:`;
                await handleSharePublicLink(type, title, content, customId, customUrl, customMessage);
              }}
              onSaveSession={(msgs, sessionTitle, sessionId, isEndingSession) => {
                // Only create/persist a Firestore session ID after user asked AND AI finished answering
                let seenUser = false;
                let hasAnswered = false;
                for (const m of msgs as any[]) {
                  if (m?.role === "user" && ((m.text && m.text.trim()) || (Array.isArray(m.images) && m.images.length > 0))) {
                    seenUser = true;
                  } else if (seenUser && m?.role === "model" && !m.isStreaming && !m.hasError && m.text && m.text.trim()) {
                    hasAnswered = true;
                    break;
                  }
                }
                if (!hasAnswered) return;

                const tutorItemContent = {
                  messages: msgs,
                };
                const targetSessionId =
                  sessionId || currentHistoryId || createFirestoreHistoryId(user?.uid);
                const existing = history.find(
                  (h) =>
                    (h.id === targetSessionId || (!sessionId && currentHistoryId && h.id === currentHistoryId)) &&
                    h.type === AppMode.TUTOR,
                );

                const derivedTitle =
                  sessionTitle ||
                  existing?.title ||
                  (formData.chapterName && formData.chapterName !== "Untitled Chapter"
                    ? formData.chapterName
                    : `${formData.subject || "General"} Tutor Session`);
                const derivedSubtitle =
                  existing?.subtitle ||
                  `${formData.gradeClass || userProfile.grade || "General"} • ${formData.subject || "AI Tutor"}`;

                if (existing) {
                  const updatedItem: HistoryItem = {
                    ...existing,
                    title: derivedTitle,
                    content: tutorItemContent,
                    timestamp: Date.now(),
                  };
                  setHistory((prev) =>
                    prev.map((h) => (h.id === existing.id ? updatedItem : h)),
                  );
                  if (!isEndingSession && currentHistoryId !== existing.id) {
                    setCurrentHistoryId(existing.id);
                  }
                  if (user) {
                    saveHistoryItemToFirestore(user.uid, updatedItem);
                  }
                  savePublicTutorSession(existing.id, {
                    title: derivedTitle,
                    subtitle: derivedSubtitle,
                    messages: msgs,
                    ownerUid: user?.uid,
                  });
                } else {
                  const newItem: HistoryItem = {
                    id: targetSessionId,
                    type: AppMode.TUTOR,
                    title: derivedTitle,
                    subtitle: derivedSubtitle,
                    timestamp: Date.now(),
                    content: tutorItemContent,
                    formData: { ...formData },
                  };
                  setHistory((prev) => [newItem, ...prev.filter((h) => h.id !== targetSessionId)]);
                  if (!isEndingSession) {
                    setCurrentHistoryId(targetSessionId);
                    syncBrowserUrl(AppMode.TUTOR, {
                      sessionId: targetSessionId,
                      isAuthenticated: Boolean(user),
                    });
                  }
                  if (user) {
                    saveHistoryItemToFirestore(user.uid, newItem);
                  }
                  savePublicTutorSession(targetSessionId, {
                    title: derivedTitle,
                    subtitle: derivedSubtitle,
                    messages: msgs,
                    ownerUid: user?.uid,
                  });
                }
              }}
              initialMessages={
                currentHistoryId
                  ? (() => {
                      const found = history.find((h) => h.id === currentHistoryId && h.type === AppMode.TUTOR);
                      if (found?.content?.messages) return found.content.messages;
                      if (Array.isArray(found?.content)) return found.content;
                      if (publicTutorSession && publicTutorSession.id === currentHistoryId) {
                        return publicTutorSession.messages;
                      }
                      return undefined;
                    })()
                  : undefined
              }
              recentSessions={history.filter((h) => h.type === AppMode.TUTOR)}
              fullHistory={history}
              activeSessionId={currentHistoryId}
              newChatNonce={tutorResetNonce}
              onSelectSession={(id) => {
                setCurrentHistoryId(id);
                if (!id) {
                  setPublicTutorSession(null);
                }
                syncBrowserUrl(AppMode.TUTOR, {
                  sessionId: id,
                  isAuthenticated: Boolean(user),
                });
              }}
              onNewSession={() => {
                setCurrentHistoryId(null);
                setPublicTutorSession(null);
                syncBrowserUrl(AppMode.TUTOR, {
                  sessionId: null,
                  isAuthenticated: Boolean(user),
                });
              }}
              onDeleteSession={async (sessionId) => {
                const updatedHistory = history.filter(h => h.id !== sessionId);
                setHistory(updatedHistory);
                const currentUid = user ? user.uid : "guest";
                safeLocalStorageSet(`history_${currentUid}`, JSON.stringify(updatedHistory));
                if (currentHistoryId === sessionId) {
                  setCurrentHistoryId(null);
                  setPublicTutorSession(null);
                  setTutorResetNonce((n) => n + 1);
                  syncBrowserUrl(AppMode.TUTOR, {
                    sessionId: null,
                    isAuthenticated: Boolean(user),
                  });
                }
                await deleteHistoryItemFromFirestore(currentUid, sessionId);
                await deleteSharedContent(sessionId);
                triggerToast("Session Deleted 🗑️", "AI Tutor session was removed from your history.", "AI Tutor");
              }}
              onCreateQuiz={() => navigateToMode(AppMode.QUIZ)}
              onBackToDashboard={() => navigateToMode(AppMode.DASHBOARD)}
              userId={user ? user.uid : undefined}
              currentTheme={SettingsService.getSettings().appearance.theme}
              onNavigateToNotes={() => navigateToMode(AppMode.NOTES)}
            />
          </div>
        );

      case AppMode.NOTES:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <NotesView
              userId={user ? user.uid : null}
              onDeductCredit={deductCredit}
              userProfile={userProfile}
              onOpenUpgrade={openPremiumModal}
            />
          </div>
        );

      case AppMode.PROFILE:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <ProfileView
              profile={userProfile}
              email={user?.email || "Guest"}
              onSave={(p, r) => handleProfileSave(p, r)}
              isOnboarding={!userProfile.hasCompletedOnboarding}
              onOpenUpgrade={openPremiumModal}
              userUid={user ? user.uid : (userProfile?.uid || null)}
              onLoadItem={loadHistoryItem}
              onNavigateMode={navigateToMode}
            />
          </div>
        );

      case AppMode.REWARDS:
        return (
          <div className="w-full min-w-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <RewardsStoreView
              userProfile={userProfile}
              onNavigateMode={navigateToMode}
            />
          </div>
        );

      case AppMode.PLUGIN:
        return (
          <div className="w-full min-w-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <PluginHubView />
          </div>
        );

      case AppMode.SETTINGS:
        return (
          <div className="w-full min-w-0 max-w-7xl mx-auto h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
            <SettingsView
              userProfile={userProfile}
              uid={user?.uid}
              onLogout={handleLogout}
              onNavigateToProfile={() => setMode(AppMode.PROFILE)}
              onOpenPremium={openPremiumModal}
              onNavigateToLegal={(legalMode) => setMode(legalMode as any)}
              onUpdateProfile={handleProfileSave}
              onOpenShortcuts={() => setShowShortcutsModal(true)}
              onOpenDevices={() => setShowDevicesModal(true)}
              devicesCount={loggedInDevices.length}
              initialTab={settingsInitialTab}
              openPinSetupTab={settingsOpenPinTab}
              onSaveRedirect={() => navigateToMode(AppMode.DASHBOARD)}
            />
          </div>
        );

      case AppMode.ABOUT:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <AboutView
              onNavigateToLegal={(legalMode) => setMode(legalMode as any)}
            />
          </div>
        );

      case AppMode.PRIVACY:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <PrivacyPolicyView onBack={() => {
              setMode(user ? AppMode.SETTINGS : AppMode.DASHBOARD);
              window.history.pushState({}, '', '/');
            }} />
          </div>
        );

      case AppMode.TERMS:
        return (
          <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <TermsOfServiceView onBack={() => {
              setMode(user ? AppMode.SETTINGS : AppMode.DASHBOARD);
              window.history.pushState({}, '', '/');
            }} />
          </div>
        );

      case AppMode.NOTIFICATIONS:
        return (
          <div className="w-full min-w-0 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <NotificationsView onNavigateToGroupInvite={handleNavigateToGroupInvite} />
          </div>
        );

      case AppMode.GROUPS:
        return (
          <div className="w-full min-w-0 h-full min-h-0 flex-1 flex flex-col max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <GroupsView
              userProfile={userProfile}
              userUid={user ? user.uid : null}
              onNavigateToNotes={() => setMode(AppMode.NOTES)}
              onOpenAuthModal={() => setShowAuthModal(true)}
              onActiveGroupChange={(group) => {
                setActiveGroupSlug(group?.slug || (group ? formatGroupSlug(group.name) : null));
              }}
              onStartDirectCall={(call) => {
                setActiveDirectCall(call);
              }}
              onStartOrJoinGroupCall={(group, type) => {
                setActiveGroupCall({
                  id: group.id,
                  groupId: group.id,
                  groupName: group.name,
                  hostUid: user ? user.uid : 'guest',
                  hostId: user ? user.uid : 'guest',
                  hostName: userProfile.displayName || 'Scholar User',
                  type,
                  startedAt: Date.now(),
                  status: 'active',
                  participants: {
                    [user ? user.uid : 'guest']: {
                      uid: user ? user.uid : 'guest',
                      displayName: userProfile.displayName || 'Scholar User',
                      photoURL: userProfile.photoURL || '',
                      joinedAt: Date.now(),
                      isMuted: false,
                      isVideoOff: type === 'audio',
                      isAudioMuted: false,
                      isVideoMuted: type === 'audio',
                      isScreenSharing: false,
                      isHandRaised: false,
                    }
                  }
                });
              }}
              activeGroupCall={activeGroupCall}
            />
          </div>
        );

      case AppMode.FRIENDS:
        return (
          <div className="w-full min-w-0 h-full min-h-0 flex-1 flex flex-col max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <DirectChatView
              user={user}
              userProfile={userProfile}
              onOpenAuthModal={() => setShowAuthModal(true)}
              onStartDirectCall={(call) => {
                setActiveDirectCall(call);
              }}
            />
          </div>
        );

      case AppMode.GROUP_INVITE:
        return (
          <div className="w-full min-w-0 h-full min-h-0 flex-1 flex flex-col max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            {pendingGroupInvite && user ? (
              <GroupInviteView
                groupId={pendingGroupInvite.groupId}
                inviterName={pendingGroupInvite.inviterName}
                groupName={pendingGroupInvite.groupName}
                currentUserId={user.uid}
                currentUserDisplayName={userProfile.displayName || 'User'}
                onAccept={() => {
                  setPendingGroupInvite(null);
                  setMode(AppMode.GROUPS);
                }}
                onDecline={() => {
                  setPendingGroupInvite(null);
                  setMode(AppMode.DASHBOARD);
                }}
                onBack={() => setMode(AppMode.DASHBOARD)}
              />
            ) : (
              <div className="p-12 text-center text-slate-500">Invalid invitation link.</div>
            )}
          </div>
        );

      case AppMode.SHARED_CONTENT:
        return (
          <div className="w-full min-w-0 max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <SharedContentView
              userId={user ? user.uid : null}
              onSelectSharedItem={(shareId) => setPublicShareId(shareId)}
            />
          </div>
        );

      default:
        return renderDashboard();
    }
  };

  if (publicShareId) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans text-slate-900 dark:text-white selection:bg-primary-100 transition-colors duration-300">
        <PublicShareViewer
          shareId={publicShareId}
          onGoToApp={() => {
            window.history.pushState({}, document.title, "/");
            setPublicShareId(null);
            setMode(AppMode.DASHBOARD);
          }}
        />
        {showAuthModal && (
          <Auth
            onClose={closeAuthModal}
            onSignUpSuccess={handleSignUpSuccess}
            onCountryDetected={setDetectedCountry}
            initialMode={authModalMode}
            prefilledIdentifier={authPrefilledIdentifier}
          />
        )}
      </div>
    );
  }

  if (showSplash) {
    return (
      <SplashScreen
        onComplete={() => {
          try {
            sessionStorage.setItem("sjtutor_splash_seen", "true");
          } catch {
            // ignore
          }
          setShowSplash(false);
        }}
      />
    );
  }

  if (isProcessingEmailLink) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center flex-col gap-4 px-4 text-center">
        <div className="relative">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-blue-500/70 bg-slate-900 p-2 shadow-xl shadow-blue-500/20 animate-pulse">
            <Logo className="w-full h-full" iconOnly noBorder />
          </div>
          <div className="absolute -bottom-1.5 -right-1.5 w-4 h-4 bg-emerald-500 rounded-full animate-ping"></div>
        </div>
        <h2 className="text-lg font-extrabold text-white tracking-tight">
          Verifying your email sign-in link...
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xs">
          Please wait a moment while we securely sign you in without a password.
        </p>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-primary-50 dark:bg-slate-900 flex items-center justify-center flex-col gap-4">
        <div className="relative">
          <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-primary-500 animate-bounce">
            <Logo className="w-full h-full" iconOnly noBorder />
          </div>
          <div className="absolute -bottom-2 -right-2 w-4 h-4 bg-primary-500 rounded-full animate-ping"></div>
        </div>
        <p className="text-slate-800 dark:text-white font-bold animate-pulse">
          Loading...
        </p>
      </div>
    );
  }

  // Brand-new passwordless email-verified user onboarding
  if (pendingEmailLinkOnboarding) {
    return (
      <BigScreenSignUpPage
        authIdentity={pendingEmailLinkOnboarding}
        onSuccess={(userData) => {
          pendingEmailLinkOnboardingRef.current = false;
          setPendingEmailLinkOnboarding(null);
          handleSignUpSuccess(userData);
        }}
        onCancel={() => {
          pendingEmailLinkOnboardingRef.current = false;
          setPendingEmailLinkOnboarding(null);
          signOut(auth).catch(() => {});
        }}
      />
    );
  }

  // Cross-device passwordless email-link confirmation modal (replaces iframe-blocked window.prompt)
  if (emailLinkConfirmModal) {
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl text-white">
          <div className="text-center mb-5">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center mx-auto mb-3 text-blue-400">
              <Logo className="w-8 h-8" iconOnly noBorder />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Confirm Your Email Address
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              You opened this sign-in link on a new browser or device. Enter the email address where you received the link to complete verification.
            </p>
          </div>

          {emailLinkConfirmModal.error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{emailLinkConfirmModal.error}</span>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const cleanEmail = emailLinkConfirmModal.emailInput.trim();
              if (!cleanEmail) return;
              setEmailLinkConfirmModal((prev) =>
                prev ? { ...prev, loading: true, error: undefined } : null
              );
              await finalizeEmailLinkAuth(cleanEmail, emailLinkConfirmModal.href);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                autoFocus
                placeholder="student@example.com"
                value={emailLinkConfirmModal.emailInput}
                onChange={(e) =>
                  setEmailLinkConfirmModal((prev) =>
                    prev ? { ...prev, emailInput: e.target.value } : null
                  )
                }
                className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-400 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={emailLinkConfirmModal.loading}
              className="w-full py-3 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white rounded-xl font-bold text-sm transition-all disabled:opacity-50 cursor-pointer"
            >
              {emailLinkConfirmModal.loading ? "Verifying..." : "Verify & Continue"}
            </button>

            <button
              type="button"
              onClick={() => {
                clearCapturedEmailLinkHref();
                setEmailLinkConfirmModal(null);
                try {
                  window.history.replaceState({}, document.title, "/");
                } catch {
                  // ignore
                }
              }}
              className="w-full py-2 text-xs text-slate-400 hover:text-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!user) {
    // Allow anyone (without logging in) to open a shared /tutor/<firebaseCreatedId> link;
    // scrolling further down as a guest automatically triggers the Sign In / Sign Up modal.
    const isGuestPublicTutorLink =
      mode === AppMode.TUTOR &&
      Boolean(currentHistoryId || pendingUrlSessionId || publicTutorSession || isLoadingPublicTutor);

    if (isGuestPublicTutorLink) {
      return (
        <>
          <PublicTutorChatView
            session={publicTutorSession}
            isLoading={isLoadingPublicTutor || Boolean(pendingUrlSessionId)}
            isAuthModalOpen={showAuthModal}
            onRequireAuth={(targetAuthMode) => openAuthModal(targetAuthMode, undefined, true)}
            onGoHome={() => {
              setCurrentHistoryId(null);
              setPublicTutorSession(null);
              setMode(AppMode.DASHBOARD);
              syncBrowserUrl(AppMode.DASHBOARD, { isAuthenticated: false });
            }}
          />
          {showAuthModal && (
            <Auth
              onClose={closeAuthModal}
              onSignUpSuccess={handleSignUpSuccess}
              onCountryDetected={setDetectedCountry}
              initialCountry={detectedCountry}
              initialMode={authModalMode}
              prefilledIdentifier={authPrefilledIdentifier}
            />
          )}
        </>
      );
    }

    // If we have shared content loaded or viewing public pages, show it in a public layout
    const hasSharedContent = summaryContent || homeworkContent || quizData;
    const isPublicPage =
      mode === AppMode.ABOUT ||
      mode === AppMode.PRIVACY ||
      mode === AppMode.TERMS ||
      mode === AppMode.PLUGIN;

    if (hasSharedContent || isPublicPage) {
      return (
        <div className="min-h-[100dvh] app-custom-bg font-sans text-slate-900 dark:text-slate-100">
          <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 min-h-[56px] safe-top flex items-center justify-between px-3 sm:px-5 sticky top-0 z-30">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-primary-500 shadow-sm flex-shrink-0 bg-white dark:bg-slate-800">
                <Logo className="w-full h-full" iconOnly noBorder />
              </div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
                SJ Tutor AI
              </h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => openAuthModal('signin')}
                className="px-3 py-2 min-h-[40px] text-slate-600 dark:text-slate-300 text-xs font-bold hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                Sign In
              </button>
              <button
                onClick={() => openAuthModal('signup')}
                className="px-3.5 sm:px-4 py-2 min-h-[40px] bg-primary-600 text-white text-xs font-bold rounded-lg hover:bg-primary-700 transition-colors"
              >
                Sign Up
              </button>
            </div>
          </header>
          <main className="p-3 sm:p-6 lg:p-8 max-w-5xl mx-auto safe-bottom">
            {isViewingShared && sharedContent ? (
              <SharedLockScreen
                type={sharedContent.type === AppMode.SUMMARY ? 'Summary' : sharedContent.type === AppMode.QUIZ ? 'Interactive Quiz' : 'Homework Solution'}
                title={sharedContent.title}
                subtitle={sharedContent.subtitle || 'AI Generated Study Guide'}
                teaser={
                  typeof sharedContent.content === 'string'
                    ? sharedContent.content.substring(0, 160) + '...'
                    : Array.isArray(sharedContent.content)
                    ? `This interactive practice quiz contains ${sharedContent.content.length} tailored challenges on ${sharedContent.title}.`
                    : 'Personalized interactive study prep.'
                }
                onAuthenticate={() => openAuthModal('signup')}
              />
            ) : (
              renderContent()
            )}
          </main>
          {showAuthModal && (
            <Auth
              onClose={closeAuthModal}
              onSignUpSuccess={handleSignUpSuccess}
              onCountryDetected={setDetectedCountry}
              initialMode={authModalMode}
              prefilledIdentifier={authPrefilledIdentifier}
            />
          )}
        </div>
      );
    }

    return (
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-slate-900 font-sans selection:bg-primary-100 selection:text-primary-900 text-slate-900 dark:text-slate-100 transition-colors duration-300">
        <LandingPage
          onGetStarted={(mode, id) => openAuthModal(mode, id)}
          countryCode={detectedCountry}
          onNavigateToLegal={(legalMode) => {
            setMode(legalMode as any);
            window.history.pushState({}, '', legalMode === 'PRIVACY' ? '/privacy' : '/terms');
          }}
        />
        {showAuthModal && (
          <Auth
            onClose={closeAuthModal}
            onSignUpSuccess={handleSignUpSuccess}
            onCountryDetected={setDetectedCountry}
            initialCountry={detectedCountry}
            initialMode={authModalMode}
            prefilledIdentifier={authPrefilledIdentifier}
          />
        )}
        {showPremiumModal && (
          <PremiumModal
            onClose={closePremiumModal}
            onPaymentSuccess={handlePaymentSuccess}
            userProfile={userProfile}
            uid={user?.uid}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] app-custom-bg font-sans selection:bg-primary-100 selection:text-primary-900 flex text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/55 z-[45] md:hidden backdrop-blur-xs"
          onClick={() => {
            setIsSidebarOpen(false);
            setIsSidebarHovered(false);
          }}
        ></div>
      )}

      <aside
        onMouseEnter={() => {
          if (
            isDesktopViewport &&
            typeof window !== "undefined" &&
            window.matchMedia("(hover: hover)").matches
          ) {
            setIsSidebarHovered(true);
          }
        }}
        onMouseLeave={() => {
          if (isDesktopViewport) {
            setIsSidebarHovered(false);
          }
        }}
        className={`fixed md:sticky top-0 left-0 z-50 h-[100dvh] safe-top safe-bottom bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 ease-in-out shrink-0 ${
          isExpanded
            ? "w-[min(17.5rem,82vw)] md:w-64 translate-x-0"
            : "w-0 -translate-x-full md:translate-x-0 md:w-[72px] md:border-r overflow-hidden"
        } shadow-2xl md:shadow-none`}
      >
        <div className="h-full flex flex-col w-full overflow-hidden">
          <div
            className={`shrink-0 border-b border-slate-100 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${isExpanded ? "px-4 py-3.5" : "p-3.5 flex justify-center"}`}
            onClick={() => {
              if (!isExpanded) {
                setIsSidebarOpen(true);
              } else {
                setMode(AppMode.DASHBOARD);
                setDashboardView("OVERVIEW");
                setSummaryContent("");
                setHomeworkContent("");
                setHomeworkFiles([]);
                setQuizData(null);
                setExistingQuizScore(undefined);
                setCurrentHistoryId(null);
                setError(null);
                const settings = SettingsService.getSettings();
                const preferredGrade = (settings.learning.grade || "").trim();
                setFormData({
                  ...INITIAL_FORM_DATA,
                  language:
                    settings.learning.language || INITIAL_FORM_DATA.language,
                  gradeClass:
                    (preferredGrade && preferredGrade.toLowerCase() !== "none"
                      ? preferredGrade
                      : userProfile.grade) || INITIAL_FORM_DATA.gradeClass,
                });
                if (window.innerWidth < 1024) setIsSidebarOpen(false);
              }
            }}
            title={!isExpanded ? "Expand Sidebar" : "Go to Dashboard"}
          >
            {isExpanded ? (
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-primary-500 shadow-sm flex-shrink-0 bg-white dark:bg-slate-800">
                    <Logo className="w-full h-full" iconOnly noBorder />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight leading-tight truncate">
                      SJ Tutor AI
                    </h1>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium uppercase tracking-wider truncate">
                      AI Study Buddy
                    </p>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSidebarOpen(false);
                    setIsSidebarHovered(false);
                  }}
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 transition-all flex-shrink-0"
                  title="Collapse Sidebar"
                  aria-label="Close Sidebar"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-primary-500 shadow-sm flex-shrink-0 bg-white dark:bg-slate-800 flex items-center justify-center">
                <Logo className="w-full h-full" iconOnly noBorder />
              </div>
            )}
          </div>

          <div
            ref={sidebarNavRef}
            className={`flex-1 min-h-0 overflow-y-auto py-2.5 ${isExpanded ? "px-2.5" : "px-2"} space-y-0.5 custom-scrollbar`}
          >
            {navItems.map((item) => {
              const isActive = mode === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (
                      item.id !== AppMode.DASHBOARD &&
                      !user
                    ) {
                      setShowAuthModal(true);
                      setIsSidebarOpen(false);
                    } else {
                      navigateToMode(item.id);
                      if (window.innerWidth < 1024) {
                        setIsSidebarOpen(false);
                      }
                    }
                  }}
                  title={!isExpanded ? item.label : undefined}
                  className={`relative w-full flex items-center ${isExpanded ? "gap-3 px-3" : "justify-center px-2"} py-2 min-h-[40px] rounded-xl transition-all duration-200 group text-[13px] ${
                    isActive
                      ? "text-primary-700 dark:text-primary-400 font-semibold"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="sidebar-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 bg-primary-50 dark:bg-slate-800 rounded-xl shadow-xs border border-primary-200/60 dark:border-slate-700"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? "text-primary-600 dark:text-primary-400" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300"}`}
                  />
                  {isExpanded && <span className="relative z-10 truncate">{item.label}</span>}
                  {Boolean((item as any).badge && (item as any).badge > 0) && (
                    <span
                      className={`relative z-10 ${isExpanded ? "ml-auto" : "absolute -top-0.5 -right-0.5"} px-1.5 py-0.5 min-w-[18px] text-center text-[10px] font-extrabold bg-amber-500 text-slate-950 rounded-full shadow-sm`}
                    >
                      {(item as any).badge}
                    </span>
                  )}
                  {isExpanded && !user &&
                    item.id !== AppMode.DASHBOARD && (
                      <div className="relative z-10 ml-auto flex-shrink-0">
                        <ArrowLeft className="w-3 h-3 text-slate-300 rotate-180" />
                      </div>
                    )}
                </button>
              );
            })}
          </div>

          <div className={`shrink-0 p-2.5 border-t border-slate-100 dark:border-slate-800 ${isExpanded ? "space-y-1.5" : "space-y-2 flex flex-col items-center"}`}>
            {user ? (
              <>
                <button
                  onClick={() => {
                    navigateToMode(AppMode.PROFILE);
                    if (window.innerWidth < 1024) setIsSidebarOpen(false);
                  }}
                  title={!isExpanded ? (userProfile.displayName || "Profile") : undefined}
                  className={`w-full flex items-center ${isExpanded ? "gap-2.5 px-2.5 py-1.5" : "justify-center p-2"} rounded-xl transition-all ${mode === AppMode.PROFILE ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                >
                  <div className="relative w-9 h-9 flex-shrink-0">
                    <svg
                      viewBox="0 0 40 40"
                      className="absolute -inset-[3px] w-[calc(100%+6px)] h-[calc(100%+6px)] -rotate-90 overflow-visible pointer-events-none"
                    >
                      <circle
                        cx="20"
                        cy="20"
                        r="18"
                        fill="transparent"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        className="text-slate-200 dark:text-slate-700"
                      />
                      <circle
                        cx="20"
                        cy="20"
                        r="18"
                        fill="transparent"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeDasharray={113.1}
                        strokeDashoffset={
                          113.1 -
                          (113.1 * calculateProfileCompletion(userProfile)) /
                            100
                        }
                        className="text-primary-600 dark:text-primary-400 transition-all duration-1000"
                      />
                    </svg>
                    <div className="relative w-full h-full rounded-full bg-primary-100 dark:bg-slate-700 border border-primary-200 dark:border-slate-600 flex items-center justify-center overflow-hidden">
                      {userProfile.photoURL ? (
                        <img
                          src={userProfile.photoURL}
                          alt="User"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-bold text-primary-700 dark:text-primary-400 text-[10px]">
                          {(userProfile.displayName || user.email || "U")
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="flex-1 text-left min-w-0">
                      <p className="text-xs font-semibold truncate text-slate-800 dark:text-white leading-tight">
                        {userProfile.displayName || "Scholar"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate leading-tight">
                        {user.email}
                      </p>
                      {Boolean(userProfile.streak && userProfile.streak > 0) && (
                        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                          <span>🔥</span> {userProfile.streak}-day streak
                        </p>
                      )}
                    </div>
                  )}
                </button>
                <div className={`${isExpanded ? "flex items-center gap-1.5" : "flex flex-col items-center gap-2 w-full"}`}>
                  <button
                    type="button"
                    id="sidebar-logout-btn"
                    onClick={() => {
                      setIsSidebarOpen(false);
                      handleLogout();
                    }}
                    title={!isExpanded ? "Sign Out" : undefined}
                    className={`${isExpanded ? "flex-1 gap-1.5 px-2.5 py-2 text-xs" : "w-full p-2"} flex items-center justify-center font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-colors cursor-pointer`}
                  >
                    <LogOut className="w-3.5 h-3.5 flex-shrink-0" />
                    {isExpanded && <span>Sign Out</span>}
                  </button>
                  <button
                    onClick={() => {
                      if (window.innerWidth < 1024) setIsSidebarOpen(false);
                      openPremiumModal();
                    }}
                    title={!isExpanded ? (userProfile.planType === "Achiever" ? "Achiever Plan" : "Upgrade Plan") : undefined}
                    className={`${isExpanded ? "flex-1 py-2 px-2.5 gap-1.5 text-xs font-bold" : "w-full p-2"} flex items-center justify-center ${
                      userProfile.planType === "Achiever"
                        ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-sm shadow-amber-500/20"
                        : "bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-sm shadow-blue-600/20"
                    } rounded-xl transition-all cursor-pointer`}
                  >
                    <Crown className="w-3.5 h-3.5 flex-shrink-0" />
                    {isExpanded && <span>{userProfile.planType === "Achiever" ? "Achiever" : "Upgrade"}</span>}
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                title={!isExpanded ? "Sign In" : undefined}
                className={`w-full flex items-center justify-center ${isExpanded ? "py-2.5 text-sm" : "p-2.5"} bg-slate-900 dark:bg-slate-700 text-white rounded-xl font-medium shadow-lg shadow-slate-900/20 hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors`}
              >
                {isExpanded ? "Sign In" : <UserIcon className="w-4 h-4 flex-shrink-0" />}
              </button>
            )}
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 flex flex-col h-[100dvh] overflow-hidden relative">
        <header className="shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 min-h-[56px] safe-top flex items-center justify-between gap-2 px-2.5 sm:px-5 sticky top-0 z-40">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className={`${isSidebarOpen ? "md:hidden" : "flex"} items-center justify-center min-w-[40px] min-h-[40px] -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all shrink-0`}
              title="Open Sidebar"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white truncate">
              {mode === AppMode.DASHBOARD
                ? "SJ Tutor AI"
                : navItems.find((n) => n.id === mode)?.label || "SJ Tutor AI"}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Compact Integrated XP / Level / Coins HUD Pill (single-line, responsive, never wraps) */}
            {user && (
              <button
                type="button"
                onClick={() => setMode(AppMode.PROFILE)}
                title={`Level ${gamificationLevelInfo?.level ?? 1} ${gamificationProfile?.currentRank || 'Beginner'} • ${(gamificationProfile?.totalXP ?? 0).toLocaleString()} XP • ${(gamificationProfile?.availableCoins ?? 0).toLocaleString()} Coins`}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-xl bg-gradient-to-r from-indigo-50 via-violet-50 to-amber-50 dark:from-indigo-950/60 dark:via-violet-950/50 dark:to-amber-950/40 border border-indigo-200/80 dark:border-indigo-800/70 hover:border-indigo-400 dark:hover:border-indigo-600 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[11px] font-black text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                  <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                  Lv.{gamificationLevelInfo?.level ?? 1}
                </span>
                <span className="inline text-[11px] font-bold text-slate-700 dark:text-slate-200 font-mono tabular-nums border-l border-indigo-200 dark:border-indigo-800 pl-1.5">
                  {(gamificationProfile?.totalXP ?? 0).toLocaleString()} XP
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 font-mono tabular-nums border-l border-indigo-200 dark:border-indigo-800 pl-1.5">
                  <Coins className="w-3 h-3 text-amber-500 shrink-0" />
                  {(gamificationProfile?.availableCoins ?? 0).toLocaleString()}
                </span>
              </button>
            )}
            <button
              onClick={handleThemeToggle}
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors hidden sm:block"
              title="Toggle Theme"
            >
              <Moon className="w-5 h-5 hidden dark:block" />
              <Sun className="w-5 h-5 block dark:hidden" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifDropdown(!showNotifDropdown);
                }}
                className={`p-2 rounded-full transition-all relative border ${
                  mode === AppMode.NOTIFICATIONS
                    ? "bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 border-primary-200 dark:border-primary-800"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                }`}
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white border border-white dark:border-slate-900 rounded-full min-w-[16px] text-center animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <NotificationDropdown
                  onClose={() => setShowNotifDropdown(false)}
                  onNavigateToAll={() => {
                    setMode(AppMode.NOTIFICATIONS);
                    setDashboardView("OVERVIEW");
                  }}
                />
              )}
            </div>

            <button
              onClick={() => setShowQRScanner(true)}
              className="hidden sm:inline-flex p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all"
              title="Scan Student ID"
            >
              <QrCode className="w-5 h-5" />
            </button>

            {/* Daily Streak Badge */}
            {((streakData.currentStreak > 0) || (userProfile.streak !== undefined && userProfile.streak > 0)) && (
              <motion.div 
                whileHover={{ scale: 1.05 }}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/60 dark:to-indigo-950/60 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 rounded-xl text-xs font-bold shadow-[0_0_14px_rgba(37,99,235,0.16)] select-none whitespace-nowrap shrink-0"
                title={`${streakData.currentStreak || userProfile.streak} Day Learning Streak`}
              >
                <span className="text-xs sm:text-sm leading-none">🔥</span>
                <span className="font-mono tabular-nums">{streakData.currentStreak || userProfile.streak}</span>
                <span className="hidden sm:inline text-[11px] font-medium text-blue-600/80 dark:text-blue-300/80">days</span>
              </motion.div>
            )}

            {/* User Account & Direct Log Out Dropdown */}
            {user ? (
              <div className="relative" ref={userDropdownRef}>
                <button
                  type="button"
                  id="header-user-menu-btn"
                  onClick={() => setShowUserDropdown(!showUserDropdown)}
                  className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1 rounded-full sm:rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-400 dark:hover:border-primary-600 bg-white dark:bg-slate-800 transition-all shadow-xs"
                  title="Account & Log Out"
                >
                  <div className="w-7 h-7 rounded-full bg-primary-600 text-white flex items-center justify-center text-xs font-bold overflow-hidden flex-shrink-0">
                    {gamificationProfile?.equippedRewards?.avatar ? (
                      <EquippedAvatarCrest
                        equippedAvatarId={gamificationProfile.equippedRewards.avatar}
                        variantId={gamificationProfile.selectedAvatarVariant}
                        sizeClass="w-7 h-7"
                      />
                    ) : userProfile.photoURL ? (
                      <img
                        src={userProfile.photoURL}
                        alt="Profile"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span>{(userProfile.displayName || user.email || "S").charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="hidden md:flex flex-col text-left">
                    <span className={`text-xs font-bold max-w-[110px] truncate leading-tight inline-flex items-center gap-1 ${
                      gamificationProfile?.equippedRewards?.name_effect === 'reward_name_effects'
                        ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-amber-500 bg-clip-text text-transparent'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}>
                      {gamificationProfile?.equippedRewards?.avatar_accessory === 'reward_royal_crown' && (
                        <Crown className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />
                      )}
                      {userProfile.displayName || "Scholar"}
                    </span>
                    <span className="text-[10px] text-slate-400 max-w-[90px] truncate leading-tight">
                      {userProfile.planType || "Free Plan"}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {showUserDropdown && (
                  <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <div className="p-3 border-b border-slate-100 dark:border-slate-800 mb-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {userProfile.displayName || "Scholar"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {user.email}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 rounded-md border border-primary-200 dark:border-primary-800">
                          {userProfile.planType || "Free"}
                        </span>
                        {userProfile.credits !== undefined && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {userProfile.credits.toLocaleString()} credits
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        setMode(AppMode.PROFILE);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left"
                    >
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        setMode(AppMode.SETTINGS);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Settings</span>
                    </button>

                    <button
                      type="button"
                      id="header-devices-btn"
                      onClick={() => {
                        setShowUserDropdown(false);
                        setShowDevicesModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left"
                    >
                      <Laptop className="w-4 h-4 text-slate-400" />
                      <span>Active Sessions &amp; Devices</span>
                      {loggedInDevices.length > 0 && (
                        <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300 rounded-md">
                          {loggedInDevices.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleThemeToggle();
                        setShowUserDropdown(false);
                      }}
                      className="sm:hidden w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left"
                    >
                      <Moon className="w-4 h-4 text-slate-400 hidden dark:block" />
                      <Sun className="w-4 h-4 text-slate-400 block dark:hidden" />
                      <span>Switch Theme</span>
                    </button>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    <button
                      type="button"
                      id="header-logout-btn"
                      onClick={() => {
                        setShowUserDropdown(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors text-left"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      <span>Terminate Session (Sign Out)</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                id="header-signin-btn"
                onClick={() => openAuthModal('signin')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-xs transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        <div
          ref={mainScrollRef}
          className={`flex-1 min-h-0 w-full min-w-0 safe-bottom ${mode === AppMode.GROUPS || mode === AppMode.FRIENDS || mode === AppMode.GROUP_INVITE || mode === AppMode.TUTOR ? 'p-2 sm:p-4 lg:p-5 overflow-hidden flex flex-col' : 'overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-6 pb-28 md:pb-28 custom-scrollbar'}`}
        >
          <div className={`w-full min-w-0 max-w-[1600px] mx-auto ${mode === AppMode.GROUPS || mode === AppMode.FRIENDS || mode === AppMode.GROUP_INVITE || mode === AppMode.TUTOR ? 'h-full min-h-0 flex-1 flex flex-col' : ''}`}>
            <div className="w-full min-w-0" style={{ display: mode === AppMode.TIMER ? "block" : "none" }}>
              <div className="w-full min-w-0 max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
                <StudyTimerView 
                  userProfile={userProfile} 
                  userId={user ? user.uid : null} 
                  userEmail={user ? user.email : null}
                  onProfileUpdate={(updates) => handleProfileSave({ ...userProfile, ...updates })}
                />
              </div>
            </div>
            {renderContent()}
          </div>
        </div>

        {/* Native Mobile Bottom Tab Navigation (< md only; hidden during full-screen chat/groups/active quiz) */}
        {mode !== AppMode.TUTOR && mode !== AppMode.GROUPS && mode !== AppMode.FRIENDS && mode !== AppMode.GROUP_INVITE && !isQuizOrExamActive && (
          <nav
            aria-label="Mobile Navigation"
            className="md:hidden shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 safe-bottom z-30"
          >
            <div className="grid grid-cols-5 h-14 items-center px-1">
              {[
                { id: AppMode.DASHBOARD, label: "Home", icon: LayoutDashboard },
                { id: AppMode.NOTES, label: "Notes", icon: Calendar },
                { id: AppMode.TUTOR, label: "AI Tutor", icon: MessageCircle },
                { id: AppMode.QUIZ, label: "Quiz", icon: BrainCircuit },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setIsSidebarOpen(false);
                      navigateToMode(tab.id);
                    }}
                    className={`flex flex-col items-center justify-center min-h-[48px] gap-0.5 rounded-xl transition-colors ${
                      active
                        ? "text-primary-600 dark:text-primary-400 font-bold"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? "scale-105" : ""}`} />
                    <span className="text-[10px] leading-none tracking-tight">{tab.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                className={`flex flex-col items-center justify-center min-h-[48px] gap-0.5 rounded-xl transition-colors ${
                  isSidebarOpen
                    ? "text-primary-600 dark:text-primary-400 font-bold"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Menu className="w-5 h-5" />
                <span className="text-[10px] leading-none tracking-tight">Menu</span>
              </button>
            </div>
          </nav>
        )}
      </main>

      {showDashboardTransition && (
        <DashboardTransition
          studentName={transitionStudentName}
          onComplete={() => setShowDashboardTransition(false)}
        />
      )}

      {showAuthModal && (
        <Auth
          onClose={closeAuthModal}
          onSignUpSuccess={handleSignUpSuccess}
          onCountryDetected={setDetectedCountry}
          initialMode={authModalMode}
          prefilledIdentifier={authPrefilledIdentifier}
        />
      )}

      {showPremiumModal && (
        <PremiumModal
          onClose={closePremiumModal}
          onPaymentSuccess={handlePaymentSuccess}
          userProfile={userProfile}
          uid={user?.uid}
        />
      )}

      {/* Floating Daily Streak Hub Widget (hidden during Deep Work Focus, AI Tutor, Quiz, or when Mobile/Tablet drawer is open) */}
      {!isDeepWorkActive &&
        !(isSidebarOpen && !isDesktopViewport) &&
        mode !== AppMode.TUTOR &&
        mode !== AppMode.QUIZ &&
        !isQuizOrExamActive && (
          <FloatingStreakWidget
            userProfile={userProfile}
            userId={user ? user.uid : null}
            onProfileUpdate={handleProfileSave}
          />
        )}

      {/* Deep Work Focus Mode Full-Screen Immersion (Hides non-essential UI, mutes notifications, 25m Pomodoro) */}
      {isDeepWorkActive && (
        <DeepWorkFocusMode
          onExit={() => setIsDeepWorkActive(false)}
          userId={user ? user.uid : null}
          userProfile={userProfile}
          onSaveQuickNote={async (noteData) => {
            const key = user ? user.uid : 'guest';
            const local = JSON.parse(localStorage.getItem(`notes_${key}`) || '[]');
            const item: NoteItem = {
              id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: noteData.title || 'Focus Note',
              content: noteData.content || '',
              subject: noteData.subject || 'General Notes',
              chapter: noteData.chapter || 'Deep Work Session',
              template: 'Blank',
              status: 'New',
              isFavorite: true,
              date: Date.now(),
              tags: ['deep-work', 'pomodoro'],
              folder: noteData.folder || 'General Notes',
            };
            const updated = [item, ...local];
            safeLocalStorageSet(`notes_${key}`, JSON.stringify(updated));
            if (user) {
              saveNotesToFirestore(user.uid, updated);
            }
          }}
        />
      )}

      <AnimatePresence>
        {showTutorial && !userProfile.isRegisteredInFirestore && <Tutorial onClose={handleTutorialClose} />}
      </AnimatePresence>

      <AnimatePresence>
        {showQRScanner && (
          <QRScanner
            onClose={() => setShowQRScanner(false)}
            onLoginSuccess={(userData) => {
              setShowQRScanner(false);
              handleSignUpSuccess(userData);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCompletionReminder && mode !== AppMode.PROFILE && !userProfile.isRegisteredInFirestore && !userProfile.hasCompletedOnboarding && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
          >
            <motion.div
              key="profile-reminder-content"
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-200 dark:border-slate-800"
            >
              <div className="relative h-32 bg-primary-600 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 opacity-20">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white rounded-full -mr-16 -mt-16 blur-2xl"></div>
                  <div className="absolute bottom-0 left-0 w-24 h-24 bg-white rounded-full -ml-12 -mb-12 blur-xl"></div>
                </div>
                <div className="relative w-20 h-20 rounded-full bg-white/20 backdrop-blur-md border-2 border-white/30 flex items-center justify-center shadow-xl">
                  <UserIcon className="w-10 h-10 text-white" />
                  <svg
                    viewBox="0 0 88 88"
                    className="absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] -rotate-90 overflow-visible pointer-events-none"
                  >
                    <circle
                      cx="44"
                      cy="44"
                      r="41"
                      fill="transparent"
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth="4"
                    />
                    <circle
                      cx="44"
                      cy="44"
                      r="41"
                      fill="transparent"
                      stroke="white"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={257.61}
                      strokeDashoffset={
                        257.61 -
                        (257.61 * calculateProfileCompletion(userProfile)) / 100
                      }
                      className="transition-all duration-1000 ease-out"
                    />
                  </svg>
                </div>
              </div>

              <div className="p-8 text-center">
                <h4 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                  Complete Your Profile
                </h4>
                <p className="text-slate-500 dark:text-slate-400 mb-6">
                  You&apos;re only{" "}
                  <span className="font-bold text-primary-600 dark:text-primary-400">
                    {100 - calculateProfileCompletion(userProfile)}%
                  </span>{" "}
                  away from a fully personalized AI experience.
                </p>

                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 mb-6 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Completion Status
                    </span>
                    <span className="text-xs font-black text-primary-600 italic">
                      {calculateProfileCompletion(userProfile)}%
                    </span>
                  </div>
                  <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-primary-600"
                      initial={{ width: 0 }}
                      animate={{
                        width: `${calculateProfileCompletion(userProfile)}%`,
                      }}
                      transition={{ duration: 1, ease: "easeOut" }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <button
                    onClick={() => {
                      if (user) {
                        localStorage.setItem(`profile_reminder_dismissed_${user.uid}`, "true");
                      }
                      setMode(AppMode.PROFILE);
                      setShowCompletionReminder(false);
                    }}
                    className="w-full py-4 bg-primary-600 text-white rounded-2xl font-bold shadow-xl shadow-primary-600/20 hover:bg-primary-700 transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    Complete Profile Now
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => {
                      if (user) {
                        localStorage.setItem(`profile_reminder_dismissed_${user.uid}`, "true");
                      }
                      setShowCompletionReminder(false);
                    }}
                    className="w-full py-3 text-slate-400 dark:text-slate-500 font-medium hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                  >
                    Maybe later
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {shareSuccessModal?.isOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-700 animate-in zoom-in-95 duration-200">
            <div className="text-center">
              <span className="text-4xl" role="img" aria-label="success">🎉</span>
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-white mt-3 mb-1">
                Public Link Created Successfully
              </h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest font-bold">
                SJ Tutor AI Sharing
              </p>
              
              <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800/80 flex flex-col gap-1 text-left mb-6">
                <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider">Title</span>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-350 truncate">{shareSuccessModal.title}</p>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider mt-1.5">Resource Type</span>
                <p className="text-[10px] font-mono font-extrabold text-primary-500 uppercase">{shareSuccessModal.type}</p>
              </div>

              <p className="text-xs text-slate-400 dark:text-slate-400 text-left mb-2 font-semibold">Share with anyone:</p>
              <div className="flex items-center gap-1.5 p-2.5 bg-slate-100 dark:bg-slate-950 rounded-xl mb-6 border border-slate-200/50 dark:border-slate-800">
                <input
                  type="text"
                  readOnly
                  value={shareSuccessModal.customUrl || `${window.location.origin}/share/${shareSuccessModal.shareId}`}
                  className="bg-transparent text-[11px] text-slate-650 dark:text-slate-400 w-full focus:outline-none select-all font-mono"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={async () => {
                    const link = shareSuccessModal.customUrl || `${window.location.origin}/share/${shareSuccessModal.shareId}`;
                    console.log("[SHARE AUDIT] Copying link from modal click:", link);
                    try {
                      await navigator.clipboard.writeText(link);
                      triggerToast("Link copied!", "The share link was copied to your clipboard.", "Important Alerts");
                    } catch (err) {
                      console.error("[SHARE AUDIT] Fallback copy inside Modal failed:", err);
                      triggerToast("Copy Failed", `Please manually select and copy the text box: ${link}`, "Important Alerts");
                    }
                  }}
                  className="py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy Link</span>
                </button>
                
                <button
                  onClick={() => {
                    const targetShareId = shareSuccessModal.shareId;
                    setShareSuccessModal(null);
                    if (targetShareId) {
                      setPublicShareId(targetShareId);
                      try {
                        window.history.pushState({}, "", `/share/${targetShareId}`);
                      } catch {
                        // ignore in restricted iframe
                      }
                    }
                  }}
                  className="py-3 bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 border border-slate-200/60 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Open Link</span>
                </button>

                <button
                  onClick={() => setShareSuccessModal(null)}
                  className="py-2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold mt-2"
                >
                  Dismiss & Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AboutModal
        isOpen={showAboutModal}
        onClose={() => setShowAboutModal(false)}
        onNavigateToLegal={(legalMode) => setMode(legalMode as any)}
      />

      <ShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      <DevicesModal
        isOpen={showDevicesModal}
        onClose={() => setShowDevicesModal(false)}
        devices={loggedInDevices}
        userId={user ? user.uid : (userProfile?.uid || auth.currentUser?.uid || null)}
        onLogoutCurrentDevice={handleLogout}
        onLogoutAllDevices={handleLogoutAllDevices}
        onTriggerToast={triggerToast}
      />

      {/* Global 1-on-1 & Group Audio/Video Calling Engine */}
      {(activeDirectCall || incomingDirectCall || activeGroupCall) && (
        <CallModal
          currentUser={{
            uid: user ? user.uid : 'guest_user',
            displayName: userProfile.displayName || 'Scholar User',
            photoURL: userProfile.photoURL || '',
          }}
          activeDirectCall={activeDirectCall}
          incomingDirectCall={incomingDirectCall}
          onCloseDirectCall={() => {
            setActiveDirectCall(null);
            setIncomingDirectCall(null);
          }}
          activeGroupCall={activeGroupCall}
          onCloseGroupCall={() => {
            setActiveGroupCall(null);
          }}
          onDirectCallAccepted={(call) => {
            setIncomingDirectCall(null);
            setActiveDirectCall(call);
          }}
          triggerToast={triggerToast}
        />
      )}

      {/* 1. Two-Step Verification on Login Modal (only when a 2-step password is actually configured) */}
      {user && !isTwoStepVerified && Boolean(userProfile.twoFactorPassword) && (
        <TwoStepLoginModal
          userProfile={userProfile}
          uid={user.uid}
          onVerifySuccess={() => {
            SecurityPinService.setTwoStepVerified(user.uid);
            setIsTwoStepVerified(true);
          }}
          onLogout={handleLogout}
          onUpdateProfile={async (updated) => {
            setUserProfile((prev) => ({ ...prev, ...updated }));
            if (user) {
              await saveProfileToFirestore(user.uid, updated);
            }
          }}
        />
      )}

      {/* 2. Security PIN Lock Screen on Refresh / Website Visit */}
      {user && isTwoStepVerified && !isPinSessionUnlocked && (!!userProfile.pinLockEnabled || !!userProfile.securityPin || !!SecurityPinService.getLocalConfig(user.uid)?.enabled) && (
        <SecurityPinLockScreen
          userProfile={userProfile}
          uid={user.uid}
          onUnlock={() => {
            SecurityPinService.setSessionUnlocked(user.uid);
            setIsPinSessionUnlocked(true);
          }}
          onLogout={handleLogout}
          onUpdateProfile={async (updated) => {
            setUserProfile((prev) => ({ ...prev, ...updated }));
            if (user) {
              await saveProfileToFirestore(user.uid, updated);
            }
          }}
        />
      )}

      {/* 3. Milestone Streak Reward Celebration Modal */}
      {pendingStreakRewardMilestone !== null && (
        <StreakRewardModal
          days={pendingStreakRewardMilestone}
          onClose={() => setPendingStreakRewardMilestone(null)}
          userCredits={userProfile.credits ?? 100}
          onClaimReward={async (days, credits) => {
            await claimMilestone(days);
            const newCredits = (userProfile.credits ?? 100) + credits;
            const claimedRewards = [...(userProfile.claimedStreakRewards || []), days];
            const updatedProf: UserProfile = {
              ...userProfile,
              credits: newCredits,
              claimedStreakRewards: claimedRewards,
            };
            setUserProfile(updatedProf);
            if (user?.uid) {
              await saveProfileToFirestore(user.uid, {
                credits: newCredits,
                claimedStreakRewards: claimedRewards,
              });
            }
            triggerToast(
              "🎉 Milestone Reward Claimed!",
              `+${credits} Credits successfully added to your balance for achieving your ${days}-Day Streak!`,
              "Daily Streak Reminders"
            );
          }}
        />
      )}
    </div>
  );
};

export default App;
