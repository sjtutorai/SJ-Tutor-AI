import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  UserProfile,
  Friendship,
  DirectChat,
  DirectMessage,
  DirectCall,
} from "../types";
import {
  searchUsersInFirestore,
  sendFriendRequestInFirestore,
  acceptFriendRequestInFirestore,
  declineOrRemoveFriendInFirestore,
  subscribeToUserFriendships,
  getOrCreateDirectChatInFirestore,
  subscribeToUserDirectChats,
  subscribeToDirectMessages,
  sendDirectMessageInFirestore,
  clearDirectChatUnreadInFirestore,
  clearDirectChatForUserInFirestore,
  deleteDirectMessageInFirestore,
  toggleDirectMessageReactionInFirestore,
  getDirectChatId,
  getFriendshipId
} from "../utils/firebaseUtils";
import { initiateDirectCall } from "../services/webrtcService";
import { useNotifications } from "./NotificationContext";
import { requestMicrophoneStream, blobToDataUrl } from "../services/audioService";
import {
  MessageSquare,
  UserPlus,
  Users,
  Search,
  Send,
  Mic,
  Check,
  X,
  ArrowLeft,
  UserCheck,
  Clock,
  Sparkles,
  Image as ImageIcon,
  CheckCheck,
  Info,
  ShieldCheck,
  ArrowDown,
  Download,
  Maximize2,
  Minimize2,
  BookOpen,
  Trash2,
  Palette,
  Brush,
  Phone,
  Video,
  RefreshCw,
} from "lucide-react";
import { compressImage } from "../utils/imageUtils";
import { motion, AnimatePresence } from "motion/react";
import { ChatBackgroundModal, ChatBgSettings } from "./ChatBackgroundModal";

interface DirectChatViewProps {
  user: any;
  userProfile: UserProfile;
  onOpenAuthModal: () => void;
  initialTargetUser?: { uid: string; displayName: string; photoURL?: string } | null;
  onStartDirectCall?: (call: DirectCall) => void;
}

export const DirectChatView: React.FC<DirectChatViewProps> = ({
  user,
  userProfile,
  onOpenAuthModal,
  initialTargetUser,
  onStartDirectCall,
}) => {
  const { triggerToast, sendNotification } = useNotifications();
  const activeUserUid: string | null = user?.uid || null;
  const currentUid = activeUserUid || "guest";
  const currentName = userProfile?.displayName || "Scholar User";
  const currentPhoto = userProfile?.photoURL || "";

  // Navigation / Tab state
  const [activeTab, setActiveTab] = useState<"chats" | "friends" | "add_friend" | "requests">("chats");

  // Direct Chats State
  const [directChats, setDirectChats] = useState<DirectChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageInput, setMessageInput] = useState("");

  // Friendships State
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [sendingRequestToUid, setSendingRequestToUid] = useState<string | null>(null);

  // User Search & Live Directory State
  const [searchQuery, setSearchQuery] = useState("");
  const [directoryUsers, setDirectoryUsers] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Active Attachment State
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingTimer, setRecordingTimer] = useState(0);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);

  // Reactions & Friend Info Modal
  const [showFriendInfoModal, setShowFriendInfoModal] = useState(false);
  const [showBgModal, setShowBgModal] = useState(false);
  const [activeMediaTab, setActiveMediaTab] = useState<'photos'|'links'|'audio'|'documents'>('photos');
  const [isEnlarged, setIsEnlarged] = useState(false);
  const [previewMediaUrl, setPreviewMediaUrl] = useState<string | null>(null);

  // Personal Direct Chat Wallpapers (Personal to this user, not shared with the other friend)
  const [personalDirectBgs, setPersonalDirectBgs] = useState<Record<string, ChatBgSettings>>(() => {
    try {
      const storageKey = `sjtutor_personal_direct_bg_${userProfile?.uid || user?.uid || 'guest'}`;
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const storageKey = `sjtutor_personal_direct_bg_${currentUid}`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setPersonalDirectBgs(JSON.parse(saved));
      }
    } catch (e) {
      console.warn("Failed to load personal direct backgrounds", e);
    }
  }, [currentUid]);

  const currentChatBg = activeChatId ? personalDirectBgs[activeChatId] : undefined;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const handleSaveChatBgSettings = (settings: ChatBgSettings) => {
    if (!activeChatId) return;
    setPersonalDirectBgs((prev) => {
      const updated = { ...prev, [activeChatId]: settings };
      try {
        const storageKey = `sjtutor_personal_direct_bg_${currentUid}`;
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch (err) {
        console.error("Failed to save personal direct wallpaper", err);
      }
      return updated;
    });
    
    triggerToast('Personal Wallpaper Saved! 🎨', 'Applied personal wallpaper to your screen for this 1-on-1 chat.', 'Important Alerts');
  };

  const handleClearChatBgSettings = () => {
    if (!activeChatId) return;
    setPersonalDirectBgs((prev) => {
      const updated = { ...prev };
      delete updated[activeChatId];
      try {
        const storageKey = `sjtutor_personal_direct_bg_${currentUid}`;
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch (err) {
        console.error("Failed to clear personal direct wallpaper", err);
      }
      return updated;
    });
    triggerToast('Wallpaper Reset', 'Reset to default theme for your view.', 'Important Alerts');
  };

  const handleScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
      if (scrollHeight - scrollTop - clientHeight > 150) {
        setShowScrollButton(true);
      } else {
        setShowScrollButton(false);
      }
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // 1. Subscribe to Friendships (primitive UID dependency prevents listener teardown on parent re-renders)
  useEffect(() => {
    if (!activeUserUid) return;
    const unsubscribe = subscribeToUserFriendships(activeUserUid, (data) => {
      setFriendships(data);
    });
    return () => unsubscribe();
  }, [activeUserUid]);

  // 2. Subscribe to Direct Chats
  useEffect(() => {
    if (!activeUserUid) return;
    const unsubscribe = subscribeToUserDirectChats(activeUserUid, (data) => {
      setDirectChats(data);
    });
    return () => unsubscribe();
  }, [activeUserUid]);

  // 3. Subscribe to Messages in Active Chat
  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    const unsubscribe = subscribeToDirectMessages(activeChatId, (data) => {
      setMessages(data);
      if (activeUserUid) {
        clearDirectChatUnreadInFirestore(activeChatId, activeUserUid);
      }
    });
    return () => unsubscribe();
  }, [activeChatId, activeUserUid]);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    if (!showScrollButton) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  // Reset scroll and scroll to bottom when switching chats
  useEffect(() => {
    setShowScrollButton(false);
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
    }, 60);
    return () => clearTimeout(timer);
  }, [activeChatId]);

  // Handle Initial Target User (e.g. passed from Profile or Leaderboard)
  useEffect(() => {
    if (initialTargetUser && activeUserUid) {
      handleStartDirectChat(initialTargetUser);
    }
  }, [initialTargetUser, activeUserUid]);

  const hasLoadedDirectoryRef = useRef(false);

  // Load/Refresh Registered Students Directory once (prevents per-keystroke Firestore thrashing & race conditions)
  const loadDirectoryUsers = useCallback(async (showSpinner = true) => {
    if (!activeUserUid) return;
    if (showSpinner) setIsSearching(true);
    try {
      const results = await searchUsersInFirestore("", activeUserUid);
      setDirectoryUsers(results);
      hasLoadedDirectoryRef.current = true;
    } catch (err) {
      console.error("Error loading students directory:", err);
    } finally {
      if (showSpinner) setIsSearching(false);
    }
  }, [activeUserUid]);

  // Initial directory load on sign-in and whenever Find Friends tab is opened
  useEffect(() => {
    if (!activeUserUid) return;
    loadDirectoryUsers(activeTab === "add_friend" && !hasLoadedDirectoryRef.current);
  }, [activeUserUid, activeTab, loadDirectoryUsers]);

  const directoryByUid = useMemo(() => {
    const map = new Map<string, any>();
    directoryUsers.forEach((u) => {
      if (u?.uid) map.set(u.uid, u);
    });
    return map;
  }, [directoryUsers]);

  const searchResults = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return directoryUsers;
    return directoryUsers.filter((u) => {
      const name = String(u.displayName || "").toLowerCase();
      const email = String(u.email || "").toLowerCase();
      const reg = String(u.registrationNumber || "").toLowerCase();
      const sjId = String(u.sjTutorId || "").toLowerCase();
      const username = String(u.username || "").toLowerCase();
      const inst = String(u.institution || "").toLowerCase();
      const uid = String(u.uid || "").toLowerCase();
      return (
        name.includes(term) ||
        email.includes(term) ||
        reg.includes(term) ||
        sjId.includes(term) ||
        username.includes(term) ||
        inst.includes(term) ||
        uid.includes(term)
      );
    });
  }, [directoryUsers, searchQuery]);

  // Auto-run a debounced live Firestore lookup when searching by email or SJ Tutor ID with 0 local matches
  const lastLiveQueryRef = useRef<string>("");
  useEffect(() => {
    if (!activeUserUid || activeTab !== "add_friend") return;
    const trimmed = searchQuery.trim().toLowerCase();
    const looksLikeEmailOrId =
      (trimmed.includes("@") && trimmed.includes(".")) ||
      trimmed.startsWith("sj-") ||
      trimmed.startsWith("sjta-");
    if (!looksLikeEmailOrId || searchResults.length > 0 || lastLiveQueryRef.current === trimmed) {
      return;
    }
    const timer = window.setTimeout(async () => {
      lastLiveQueryRef.current = trimmed;
      setIsSearching(true);
      try {
        const liveMatches = await searchUsersInFirestore(trimmed, activeUserUid);
        if (liveMatches.length > 0) {
          setDirectoryUsers((prev) => {
            const merged = new Map<string, any>();
            prev.forEach((u) => { if (u?.uid) merged.set(u.uid, u); });
            liveMatches.forEach((u) => { if (u?.uid) merged.set(u.uid, u); });
            return Array.from(merged.values());
          });
        }
      } catch (err) {
        console.warn("Live email/ID friend lookup notice:", err);
      } finally {
        setIsSearching(false);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [activeUserUid, activeTab, searchQuery, searchResults.length]);

  // Search Users Form Submit Handler (forces a fresh Firestore fetch with active query)
  const handleSearchUsers = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeUserUid) {
      onOpenAuthModal();
      return;
    }
    setIsSearching(true);
    try {
      const [allUsers, targetedUsers] = await Promise.all([
        searchUsersInFirestore("", activeUserUid),
        searchQuery.trim() ? searchUsersInFirestore(searchQuery.trim(), activeUserUid) : Promise.resolve([]),
      ]);
      const merged = new Map<string, any>();
      allUsers.forEach((u) => { if (u?.uid) merged.set(u.uid, u); });
      targetedUsers.forEach((u) => { if (u?.uid) merged.set(u.uid, u); });
      setDirectoryUsers(Array.from(merged.values()));
      hasLoadedDirectoryRef.current = true;
    } catch (err) {
      console.error("Error searching students directory:", err);
    } finally {
      setIsSearching(false);
    }
  };

  // Send Friend Request (with optimistic UI update & rollback on error)
  const handleSendFriendRequest = async (targetUser: any) => {
    if (!activeUserUid) {
      onOpenAuthModal();
      return;
    }
    if (!targetUser?.uid || sendingRequestToUid === targetUser.uid) return;

    const friendshipId = getFriendshipId(activeUserUid, targetUser.uid);
    const optimisticFriendship: Friendship = {
      id: friendshipId,
      users: [activeUserUid, targetUser.uid],
      status: "pending",
      requestedBy: activeUserUid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      userDetails: {
        [activeUserUid]: {
          uid: activeUserUid,
          displayName: userProfile.displayName || "Student",
          photoURL: userProfile.photoURL || "",
          email: (userProfile.email || user?.email || "").trim().toLowerCase(),
          registrationNumber: userProfile.registrationNumber || (userProfile as any).sjTutorId || "",
          institution: userProfile.institution || "",
          grade: userProfile.grade || "",
        },
        [targetUser.uid]: {
          uid: targetUser.uid,
          displayName: targetUser.displayName || "Student",
          photoURL: targetUser.photoURL || "",
          email: targetUser.email || "",
          registrationNumber: targetUser.registrationNumber || "",
        },
      },
    };

    setSendingRequestToUid(targetUser.uid);
    setFriendships((prev) => [
      optimisticFriendship,
      ...prev.filter((f) => f.id !== friendshipId),
    ]);

    try {
      const success = await sendFriendRequestInFirestore(activeUserUid, userProfile, targetUser);
      if (success) {
        triggerToast("Friend Request Sent! 🎉", `Invitation sent to ${targetUser.displayName}.`, "Important Alerts");
        // Notify recipient via system notification
        sendNotification(
          "New Friend Request 🤝",
          `${userProfile.displayName || "A fellow student"} sent you a friend request on SJ Tutor AI!`,
          "Important Alerts",
          targetUser.uid
        ).catch(() => {});
      } else {
        setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
        triggerToast("Request Failed", "Could not send request right now. Please check your connection and try again.", "Important Alerts");
      }
    } finally {
      setSendingRequestToUid(null);
    }
  };

  // Accept Friend Request
  const handleAcceptRequest = async (friendship: Friendship) => {
    if (!activeUserUid) return;
    setFriendships((prev) =>
      prev.map((f) => (f.id === friendship.id ? { ...f, status: "accepted", updatedAt: Date.now() } : f))
    );
    const success = await acceptFriendRequestInFirestore(friendship.id, activeUserUid);
    if (success) {
      const requesterName = friendship.userDetails?.[friendship.requestedBy]?.displayName || "Friend";
      triggerToast("Friend Request Accepted! 🤝", `You are now connected with ${requesterName}.`, "Important Alerts");
      
      // Notify requester
      sendNotification(
        "Friend Request Accepted! 🎉",
        `${userProfile.displayName || "A student"} accepted your friend request! You can now message 1-on-1.`,
        "Important Alerts",
        friendship.requestedBy
      ).catch(() => {});

      setActiveTab("chats");
    } else {
      setFriendships((prev) =>
        prev.map((f) => (f.id === friendship.id ? { ...f, status: "pending" } : f))
      );
      triggerToast("Accept Failed", "Could not accept request. Please try again.", "Important Alerts");
    }
  };

  // Decline / Cancel / Remove Friend
  const handleDeclineOrRemove = async (friendshipId: string, name: string) => {
    const previous = friendships;
    setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
    const success = await declineOrRemoveFriendInFirestore(friendshipId);
    if (success) {
      triggerToast("Connection Updated", `Friend request with ${name} was removed.`, "Important Alerts");
    } else {
      setFriendships(previous);
      triggerToast("Update Failed", "Could not update request. Please try again.", "Important Alerts");
    }
  };

  // Start 1-on-1 Direct Chat with a Friend
  const handleDownloadImage = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error("Error downloading image:", error);
      window.open(url, "_blank"); // Fallback
    }
  };

  const handleStartDirectChat = async (targetUserDetails: { uid: string; displayName: string; photoURL?: string }) => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    const chatId = await getOrCreateDirectChatInFirestore(
      user.uid,
      { uid: user.uid, displayName: userProfile.displayName, photoURL: userProfile.photoURL },
      targetUserDetails
    );
    setActiveChatId(chatId);
    setActiveTab("chats");
  };

  // Voice Note Recording
  const toggleVoiceNoteRecording = async () => {
    if (isRecordingVoice) {
      // Stop recording
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
      setIsRecordingVoice(false);

      let voiceDataUrl = '';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          await new Promise<void>((resolve) => {
            if (!mediaRecorderRef.current) return resolve();
            mediaRecorderRef.current.onstop = () => resolve();
            mediaRecorderRef.current.stop();
          });
        } catch (e) {
          console.warn('Voice note recorder stop error:', e);
        }
      }

      if (audioChunksRef.current.length > 0) {
        const mimeType = mediaRecorderRef.current?.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size > 200) {
          try {
            voiceDataUrl = await blobToDataUrl(blob);
          } catch (e) {
            console.warn('Audio blob conversion error:', e);
          }
        }
      }

      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(t => t.stop());
        audioStreamRef.current = null;
      }

      audioChunksRef.current = [];
      handleSendMessage("voice", voiceDataUrl);
    } else {
      // Start recording
      try {
        const stream = await requestMicrophoneStream();
        audioStreamRef.current = stream;
        audioChunksRef.current = [];

        let mimeType = 'audio/webm;codecs=opus';
        if (typeof MediaRecorder !== 'undefined' && !MediaRecorder.isTypeSupported(mimeType)) {
          if (MediaRecorder.isTypeSupported('audio/webm')) mimeType = 'audio/webm';
          else if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
          else mimeType = '';
        }

        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        recorder.start(250);

        setIsRecordingVoice(true);
        setRecordingTimer(0);
        recordingIntervalRef.current = setInterval(() => {
          setRecordingTimer((prev) => prev + 1);
        }, 1000);
      } catch (err: any) {
        console.error('Failed to start voice note recording:', err);
        triggerToast("Microphone Notice", err.message || "Please allow microphone access to record voice notes.", "Important Alerts");
      }
    }
  };

  // Image Upload Handler
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImage(reader.result as string);
        setSelectedImage(compressed);
      };
      reader.readAsDataURL(file);
    }
  };

  // Send Direct Message
  const handleSendMessage = async (msgType: 'text' | 'image' | 'voice' = 'text', voicePayloadUrl?: string) => {
    if (!user || !activeChatId) return;

    if (msgType === 'text' && !messageInput.trim() && !selectedImage) return;

    const activeChat = directChats.find((c) => c.id === activeChatId);
    if (!activeChat) return;

    const recipientUid = activeChat.participants.find((p) => p !== user.uid) || "";

    if (recipientUid && !acceptedFriendUids.has(recipientUid)) {
      triggerToast("Friendship Required 🔒", "You are no longer friends with this user. Chat disabled.", "Important Alerts");
      return;
    }

    const messageText = msgType === 'voice' 
      ? `🎤 Voice Note (${recordingTimer || 3}s)` 
      : messageInput.trim();

    const newMsg: DirectMessage = {
      id: Date.now().toString() + Math.random().toString(36).substring(2, 6),
      chatId: activeChatId,
      senderId: user.uid,
      senderName: userProfile.displayName || "Student",
      senderAvatar: userProfile.photoURL || "",
      text: messageText,
      timestamp: Date.now(),
      type: selectedImage ? 'image' : msgType,
      mediaUrl: selectedImage || undefined,
      voiceUrl: msgType === 'voice' ? (voicePayloadUrl || 'simulated_voice_note') : undefined,
      status: 'sent',
    };

    setMessageInput("");
    setSelectedImage(null);
    setRecordingTimer(0);

    const success = await sendDirectMessageInFirestore(activeChatId, newMsg, recipientUid);
    if (success && recipientUid) {
      // Send real-time notification to recipient
      sendNotification(
        `Direct Message from ${userProfile.displayName || "Friend"} 💬`,
        messageText,
        "Important Alerts",
        recipientUid
      ).catch(() => {});
    }
  };

  // Reaction Toggle
  const handleToggleReaction = async (msgId: string, emoji: string) => {
    if (!user || !activeChatId) return;
    await toggleDirectMessageReactionInFirestore(activeChatId, msgId, emoji, user.uid);
  };

  // Delete Friend
  const handleRemoveFriend = async (friendshipId: string, friendName: string) => {
    if (!user) return;
    
    const friendship = friendships.find(f => f.id === friendshipId);
    const friendUid = friendship?.users.find(u => u !== user.uid);

    const success = await declineOrRemoveFriendInFirestore(friendshipId);
    if (success) {
      if (friendUid) {
        const chatId = getDirectChatId(user.uid, friendUid);
        if (activeChatId === chatId) {
          setActiveChatId(null);
        }
      }
      triggerToast("Friend Removed 🗑️", `${friendName} was removed from your friends list and chat ended.`, "Important Alerts");
      setFriendships(prev => prev.filter(f => f.id !== friendshipId));
    } else {
      triggerToast("Error", "Failed to remove friend. Please try again.", "Important Alerts");
    }
  };

  // Delete Chat History
  const handleDeleteChat = async (chatId: string, friendName: string) => {
    if (!user) return;
    const success = await clearDirectChatForUserInFirestore(chatId, user.uid);
    if (success) {
      triggerToast("Chat Deleted 🗑️", `Chat history with ${friendName} was cleared.`, "Important Alerts");
      if (activeChatId === chatId) {
        setActiveChatId(null);
      }
    } else {
      triggerToast("Error", "Failed to clear chat history.", "Important Alerts");
    }
  };

  // Initiate 1-on-1 Audio or Video Call
  const handleStartCall = async (type: "audio" | "video") => {
    if (!user || user.isAnonymous) {
      onOpenAuthModal();
      return;
    }
    if (!activeChatId || !activeFriendDetails) return;

    try {
      const callId = await initiateDirectCall({
        chatId: activeChatId,
        callerId: currentUid,
        callerName: currentName,
        callerAvatar: currentPhoto,
        receiverId: activeFriendDetails.uid,
        receiverName: activeFriendDetails.displayName,
        receiverAvatar: activeFriendDetails.photoURL || "",
        type,
      });

      if (onStartDirectCall) {
        onStartDirectCall({
          id: callId,
          chatId: activeChatId,
          callerId: currentUid,
          callerName: currentName,
          callerAvatar: currentPhoto,
          receiverId: activeFriendDetails.uid,
          receiverName: activeFriendDetails.displayName,
          receiverAvatar: activeFriendDetails.photoURL || "",
          type,
          status: "ringing",
          startedAt: Date.now(),
        });
      }
      triggerToast(
        `Calling ${activeFriendDetails.displayName}... 📞`,
        `Starting 1-on-1 ${type === "video" ? "Video" : "Audio"} Call...`,
        "Important Alerts"
      );
    } catch (err) {
      console.error("Failed to start direct call:", err);
      triggerToast("Call Error", "Could not start call. Please verify permissions.", "Important Alerts");
    }
  };

  // Delete Individual Message
  const handleDeleteDirectMessage = async (msgId: string) => {
    if (!activeChatId) return;
    setMessages(prev => prev.filter(m => m.id !== msgId));
    const success = await deleteDirectMessageInFirestore(activeChatId, msgId);
    if (success) {
      triggerToast("Message Deleted 🗑️", "Message was permanently removed.", "Important Alerts");
    } else {
      triggerToast("Error", "Failed to delete message from server.", "Important Alerts");
    }
  };

  // Computed Lists
  const pendingRequests = friendships.filter(
    (f) => f.status === "pending" && f.requestedBy !== activeUserUid
  );
  const sentRequests = friendships.filter(
    (f) => f.status === "pending" && f.requestedBy === activeUserUid
  );
  const acceptedFriends = friendships.filter((f) => f.status === "accepted");
  const acceptedFriendUids = new Set(
    acceptedFriends.flatMap((f) => f.users).filter((uid) => uid !== activeUserUid)
  );

  const activeDirectChats = directChats.filter((chat) => {
    const friendUid = chat.participants.find((p) => p !== activeUserUid) || "";
    return acceptedFriendUids.has(friendUid);
  });

  const activeChat = directChats.find((c) => c.id === activeChatId);
  const activeFriendUid = activeChat?.participants.find((p) => p !== activeUserUid);
  const activeFriendDetails = activeChat && activeFriendUid ? activeChat.participantDetails?.[activeFriendUid] : null;
  const isFriendConnected = activeFriendUid ? acceptedFriendUids.has(activeFriendUid) : false;

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto p-6 md:p-10 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl my-8">
        <div className="w-20 h-20 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <MessageSquare className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">1-on-1 Friend Chat & Messaging</h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-8 leading-relaxed">
          Connect directly with fellow students, exchange study notes, voice recordings, and direct messages in private 1-on-1 chats.
        </p>
        <button
          onClick={onOpenAuthModal}
          className="px-8 py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-2xl shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0"
        >
          Sign In to Access Friend Chat
        </button>
      </div>
    );
  }

  const visibleMessages = messages.filter(msg => !activeChat?.clearedAt?.[user?.uid] || msg.timestamp > activeChat.clearedAt[user.uid]);
  
  const chatPhotos = visibleMessages.filter(m => m.type === 'image' && m.mediaUrl);
  const chatLinks = visibleMessages.filter(m => /https?:\/\/[^\s]+/.test(m.text));
  const chatAudio = visibleMessages.filter(m => m.type === 'voice' && m.voiceUrl);
  const chatDocs = visibleMessages.filter(m => m.type === 'note' && m.noteData);

  return (
    <div className="w-full h-full min-h-0 flex-1 flex flex-col space-y-3">
      {/* Top Header & Section Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <MessageSquare className="w-4 h-4" />
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Direct Friend Chat</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Private 1-on-1 messaging, friend connections, and direct study support
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto shrink-0">
          <button
            onClick={() => { setActiveChatId(null); setActiveTab("chats"); }}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "chats"
                ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Messages</span>
            {directChats.some((c) => (c.unreadCount?.[user.uid] || 0) > 0) && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            )}
          </button>

          <button
            onClick={() => { setActiveChatId(null); setActiveTab("friends"); }}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "friends"
                ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Friends ({acceptedFriends.length})</span>
          </button>

          <button
            onClick={() => { setActiveChatId(null); setActiveTab("requests"); }}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap relative cursor-pointer ${
              activeTab === "requests"
                ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Requests</span>
            {pendingRequests.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500 text-slate-950 rounded-full">
                {pendingRequests.length}
              </span>
            )}
          </button>

          <button
            onClick={() => { setActiveChatId(null); setActiveTab("add_friend"); }}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "add_friend"
                ? "bg-amber-500 text-slate-950 font-bold shadow-md"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Find Friends</span>
          </button>
        </div>
      </div>

      {/* MAIN CONTAINER */}
      <div className="flex-1 min-h-0 w-full bg-white dark:bg-slate-900 shadow-xl flex flex-col md:flex-row overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 transition-all duration-300">
        {/* LEFT SIDEBAR: Conversation List / Friends List */}
        <div className={`w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/50 dark:bg-slate-900/50 min-h-0 h-full ${activeChatId ? "hidden md:flex" : "flex"}`}>
          
          {/* TAB 1: Direct Message Conversations */}
          {activeTab === "chats" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-4 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Direct Messages</h3>
                <span className="text-xs text-slate-500">{activeDirectChats.length} Conversations</span>
              </div>

              {pendingRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setActiveChatId(null); setActiveTab("requests"); }}
                  className="mx-3 mt-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 text-left hover:bg-amber-500/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold flex items-center justify-center shrink-0">
                      {pendingRequests.length}
                    </span>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 truncate">
                      New friend request{pendingRequests.length > 1 ? "s" : ""} waiting!
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    Review →
                  </span>
                </button>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 custom-scrollbar scroll-smooth overscroll-contain">
                {activeDirectChats.length === 0 ? (
                  <div className="text-center py-12 px-4">
                    <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No Direct Messages Yet</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">Connect with friends to start private 1-on-1 study conversations.</p>
                    <button
                      onClick={() => setActiveTab("add_friend")}
                      className="px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl transition-all"
                    >
                      Find Friends
                    </button>
                  </div>
                ) : (
                  activeDirectChats.map((chat) => {
                    const friendUid = chat.participants.find((p) => p !== user.uid) || "";
                    const friendDetails = chat.participantDetails?.[friendUid] || { displayName: "Friend", photoURL: "" };
                    const unread = chat.unreadCount?.[user.uid] || 0;
                    const isSelected = activeChatId === chat.id;

                    return (
                      <div
                        key={chat.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setActiveChatId(chat.id);
                          clearDirectChatUnreadInFirestore(chat.id, user.uid);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveChatId(chat.id);
                            clearDirectChatUnreadInFirestore(chat.id, user.uid);
                          }
                        }}
                        className={`w-full text-left p-3 rounded-2xl transition-all flex items-center gap-3 relative cursor-pointer select-none ${
                          isSelected
                            ? "bg-amber-500/10 border border-amber-500/30 text-slate-900 dark:text-white"
                            : "hover:bg-slate-200/50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {/* Avatar */}
                        <div className="relative">
                          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center overflow-hidden border border-amber-500/30">
                            {friendDetails.photoURL ? (
                              <img src={friendDetails.photoURL} alt={friendDetails.displayName || 'Student'} className="w-full h-full object-cover" />
                            ) : (
                              (friendDetails.displayName?.charAt(0) || 'S').toUpperCase()
                            )}
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                        </div>

                        {/* Name & Snippet */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <h4 className="text-sm font-semibold truncate text-slate-900 dark:text-white">
                              {friendDetails.displayName}
                            </h4>
                            {chat.lastMessage?.timestamp && (!chat.clearedAt?.[user.uid] || chat.lastMessage.timestamp > chat.clearedAt[user.uid]) && (
                              <span className="text-[10px] text-slate-400">
                                {new Date(chat.lastMessage.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {(chat.clearedAt?.[user.uid] && chat.lastMessage?.timestamp && chat.lastMessage.timestamp <= chat.clearedAt[user.uid]) 
                              ? "Chat cleared" 
                              : chat.lastMessage?.text || "Started a conversation"}
                          </p>
                        </div>

                        {/* Unread badge & Delete chat action */}
                        <div className="flex items-center gap-1 shrink-0">
                          {unread > 0 && (
                            <span className="w-5 h-5 bg-amber-500 text-slate-950 text-[10px] font-extrabold rounded-full flex items-center justify-center">
                              {unread}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteChat(chat.id, friendDetails.displayName);
                            }}
                            className="p-1.5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition cursor-pointer"
                            title="Delete Chat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Connected Friends List */}
          {activeTab === "friends" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-4 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Connected Friends ({acceptedFriends.length})</h3>
                <button
                  type="button"
                  onClick={() => loadDirectoryUsers(true)}
                  disabled={isSearching}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-500/20 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer disabled:opacity-50"
                  title="Refresh friends list"
                >
                  <RefreshCw className={`w-3 h-3 ${isSearching ? "animate-spin" : ""}`} />
                  <span>Sync</span>
                </button>
              </div>

              {pendingRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setActiveChatId(null); setActiveTab("requests"); }}
                  className="mx-3 mt-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 text-left hover:bg-amber-500/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold flex items-center justify-center shrink-0">
                      {pendingRequests.length}
                    </span>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 truncate">
                      Pending incoming request{pendingRequests.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    Open →
                  </span>
                </button>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 custom-scrollbar scroll-smooth overscroll-contain">
                {acceptedFriends.length === 0 ? (
                  <div className="text-center py-12 px-4">
                    <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No Friends Connected Yet</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">Use the Find Friends tab to search and add fellow students.</p>
                    <button
                      onClick={() => setActiveTab("add_friend")}
                      className="px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 rounded-xl"
                    >
                      Find Friends Now
                    </button>
                  </div>
                ) : (
                  acceptedFriends.map((friendship) => {
                    const friendUid = friendship.users.find((u) => u !== activeUserUid) || "";
                    const dirInfo = directoryByUid.get(friendUid);
                    const storedInfo = friendship.userDetails?.[friendUid];
                    const friendInfo = {
                      displayName: storedInfo?.displayName || dirInfo?.displayName || "Student",
                      photoURL: storedInfo?.photoURL || dirInfo?.photoURL || "",
                      email: storedInfo?.email || dirInfo?.email || "",
                      registrationNumber: (storedInfo as any)?.registrationNumber || dirInfo?.registrationNumber || dirInfo?.sjTutorId || "",
                    };

                    return (
                      <div
                        key={friendship.id}
                        className="p-3 bg-white dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-3 hover:shadow-sm transition-all"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center overflow-hidden border border-amber-500/30 shrink-0">
                            {friendInfo.photoURL ? (
                              <img src={friendInfo.photoURL} alt={friendInfo.displayName || 'Student'} className="w-full h-full object-cover" />
                            ) : (
                              (friendInfo.displayName?.charAt(0) || 'S').toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {friendInfo.displayName}
                            </h4>
                            {friendInfo.email && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {friendInfo.email}
                              </p>
                            )}
                            {friendInfo.registrationNumber && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 font-mono truncate">
                                ID: {friendInfo.registrationNumber}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => handleStartDirectChat({ uid: friendUid, displayName: friendInfo.displayName, photoURL: friendInfo.photoURL })}
                            className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500 hover:text-slate-950 text-amber-600 dark:text-amber-400 text-xs font-semibold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                          <button
                            onClick={() => handleRemoveFriend(friendship.id, friendInfo.displayName)}
                            className="p-1.5 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white dark:text-rose-400 text-xs font-semibold rounded-xl transition-all flex items-center justify-center cursor-pointer"
                            title="Remove Friend"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Find Friends Search */}
          {activeTab === "add_friend" && (
            <div className="flex-1 min-h-0 flex flex-col p-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Find & Connect Friends</h3>
                <button
                  type="button"
                  onClick={() => loadDirectoryUsers(true)}
                  disabled={isSearching}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-500/20 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer disabled:opacity-50"
                  title="Refresh student directory"
                >
                  <RefreshCw className={`w-3 h-3 ${isSearching ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-tight">
                Search registered students by name, Gmail / email, SJ Tutor ID, or institution to send friend requests.
              </p>
              
              <form onSubmit={handleSearchUsers} className="relative mb-4">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search by name, Gmail, or SJ Tutor ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </form>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 custom-scrollbar scroll-smooth overscroll-contain">
                {isSearching ? (
                  <div className="text-center py-8 text-xs text-slate-500">Loading registered students...</div>
                ) : searchResults.length === 0 ? (
                  <div className="text-center py-8 px-4 text-xs text-slate-500 dark:text-slate-400">
                    <UserPlus className="w-8 h-8 text-amber-500/40 mx-auto mb-2" />
                    <p className="font-medium text-slate-700 dark:text-slate-300">No registered student found</p>
                    {searchQuery.includes("@") ? (
                      <p className="mt-1.5 leading-relaxed">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{searchQuery.trim()}</span> has not signed in to SJ Tutor AI yet. Ask them to sign in once, then tap Refresh.
                      </p>
                    ) : (
                      <p className="mt-1">Try typing a different name, SJ Tutor ID, or email address, or tap Refresh.</p>
                    )}
                  </div>
                ) : (
                  searchResults.map((st) => {
                    const existingFriendship = friendships.find((f) => f.users.includes(st.uid));
                    const isFriend = existingFriendship?.status === "accepted";
                    const isPending = existingFriendship?.status === "pending";
                    const idLabel = st.sjTutorId || st.registrationNumber;

                    return (
                      <div
                        key={st.uid}
                        className="p-3 bg-white dark:bg-slate-800/60 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center overflow-hidden border border-amber-500/30 shrink-0">
                            {st.photoURL ? (
                              <img src={st.photoURL} alt={st.displayName || 'Student'} className="w-full h-full object-cover" />
                            ) : (
                              (st.displayName?.charAt(0) || 'S').toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{st.displayName}</h4>
                            {st.email && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{st.email}</p>
                            )}
                            {idLabel && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 font-mono truncate">ID: {idLabel}</p>
                            )}
                          </div>
                        </div>

                        {isFriend ? (
                          <button
                            onClick={() => handleStartDirectChat(st)}
                            className="px-3 py-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-center gap-1 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Friends</span>
                          </button>
                        ) : isPending && existingFriendship?.requestedBy !== activeUserUid ? (
                          <button
                            onClick={() => existingFriendship && handleAcceptRequest(existingFriendship)}
                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                        ) : isPending ? (
                          <span className="px-3 py-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-semibold rounded-xl flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Sent</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => handleSendFriendRequest(st)}
                            disabled={sendingRequestToUid === st.uid}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{sendingRequestToUid === st.uid ? "Sending..." : "Add"}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Incoming & Sent Requests */}
          {activeTab === "requests" && (
            <div className="flex-1 min-h-0 flex flex-col p-4">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-5 custom-scrollbar scroll-smooth overscroll-contain">
                {/* Incoming Requests */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Incoming Requests ({pendingRequests.length})
                    </h3>
                  </div>
                  {pendingRequests.length === 0 ? (
                    <div className="text-center py-5 px-3 rounded-2xl bg-slate-100/70 dark:bg-slate-800/40 text-xs text-slate-500">
                      No incoming friend requests.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingRequests.map((req) => {
                        const dirReq = directoryByUid.get(req.requestedBy);
                        const storedReq = req.userDetails?.[req.requestedBy];
                        const reqUser = {
                          displayName: storedReq?.displayName || dirReq?.displayName || "Student",
                          photoURL: storedReq?.photoURL || dirReq?.photoURL || "",
                          email: storedReq?.email || dirReq?.email || "",
                        };

                        return (
                          <div
                            key={req.id}
                            className="p-3 bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center overflow-hidden shrink-0">
                                {reqUser.photoURL ? (
                                  <img src={reqUser.photoURL} alt={reqUser.displayName || 'Student'} className="w-full h-full object-cover" />
                                ) : (
                                  (reqUser.displayName?.charAt(0) || 'S').toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{reqUser.displayName}</h4>
                                {reqUser.email && (
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{reqUser.email}</p>
                                )}
                                <p className="text-[10px] text-amber-600 dark:text-amber-400">Wants to connect with you</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => handleAcceptRequest(req)}
                                className="p-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-all cursor-pointer"
                                title="Accept"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeclineOrRemove(req.id, reqUser.displayName)}
                                className="p-2 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-rose-500 hover:text-white transition-all cursor-pointer"
                                title="Decline"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sent Requests */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Sent Requests ({sentRequests.length})
                    </h3>
                  </div>
                  {sentRequests.length === 0 ? (
                    <div className="text-center py-5 px-3 rounded-2xl bg-slate-100/70 dark:bg-slate-800/40 text-xs text-slate-500">
                      No pending sent requests.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {sentRequests.map((req) => {
                        const targetUid = req.users.find((u) => u !== activeUserUid) || "";
                        const dirTarget = directoryByUid.get(targetUid);
                        const storedTarget = req.userDetails?.[targetUid];
                        const targetDetails = {
                          displayName: storedTarget?.displayName || dirTarget?.displayName || "Student",
                          photoURL: storedTarget?.photoURL || dirTarget?.photoURL || "",
                          email: storedTarget?.email || dirTarget?.email || "",
                        };

                        return (
                          <div
                            key={req.id}
                            className="p-3 bg-white dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 rounded-2xl flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center overflow-hidden shrink-0">
                                {targetDetails.photoURL ? (
                                  <img src={targetDetails.photoURL} alt={targetDetails.displayName || 'Student'} className="w-full h-full object-cover" />
                                ) : (
                                  (targetDetails.displayName?.charAt(0) || 'S').toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{targetDetails.displayName}</h4>
                                {targetDetails.email && (
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{targetDetails.email}</p>
                                )}
                                <p className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>Waiting for approval</span>
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => handleDeclineOrRemove(req.id, targetDetails.displayName)}
                              className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-500 hover:text-white text-[11px] font-semibold rounded-xl transition-all cursor-pointer shrink-0"
                              title="Cancel request"
                            >
                              Cancel
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT MAIN PANEL: Active 1-on-1 Chat Room */}
        {(() => {
          const hasBg = Boolean(currentChatBg?.imageUrl || currentChatBg?.bgColor);

          return (
            <div 
              className={`flex-1 min-h-0 flex flex-col relative ${!activeChatId ? "hidden md:flex items-center justify-center" : "flex"} ${
                hasBg ? "" : "bg-white dark:bg-slate-900"
              } overflow-hidden ${
                isEnlarged ? "fixed inset-0 z-[100] h-[100dvh] w-full bg-white dark:bg-slate-950 flex" : ""
              }`}
              style={{
                background: currentChatBg?.bgColor || undefined,
              }}
            >
              {/* Background Image Layer with Blur (Personal Wallpaper) */}
              {currentChatBg?.imageUrl && (
                <div 
                  className="absolute inset-0 bg-cover bg-center pointer-events-none z-0 transition-all"
                  style={{
                    backgroundImage: `url(${currentChatBg.imageUrl})`,
                    filter: (currentChatBg.blur || 0) > 0 ? `blur(${currentChatBg.blur}px)` : undefined,
                    transform: (currentChatBg.blur || 0) > 0 ? 'scale(1.05)' : undefined,
                  }}
                />
              )}

              {/* Semi-transparent overlay for text readability */}
              {hasBg && (
                <div 
                  className="absolute inset-0 bg-black pointer-events-none z-0 transition-opacity" 
                  style={{ opacity: currentChatBg?.overlayOpacity ?? 0.45 }}
                />
              )}

              {activeChatId && activeFriendDetails ? (
                <>
                  {/* CHAT HEADER */}
                  <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-sm z-10">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setActiveChatId(null)}
                        className="p-2 -ml-2 text-slate-500 hover:text-slate-900 dark:hover:text-white md:hidden"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>

                      <div className="relative">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center overflow-hidden border border-amber-500/30">
                          {activeFriendDetails.photoURL ? (
                            <img src={activeFriendDetails.photoURL} alt={activeFriendDetails.displayName || 'Student'} className="w-full h-full object-cover" />
                          ) : (
                            (activeFriendDetails.displayName?.charAt(0) || 'S').toUpperCase()
                          )}
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {activeFriendDetails.displayName}
                          <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        </h3>
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Online & Direct Connected</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {/* Audio Call Button */}
                      <button
                        onClick={() => handleStartCall("audio")}
                        className="p-2 text-emerald-600 dark:text-emerald-400 bg-emerald-50/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 rounded-xl transition-all cursor-pointer shadow-sm flex items-center gap-1"
                        title={`Start 1-on-1 Voice Call with ${activeFriendDetails.displayName}`}
                      >
                        <Phone className="w-5 h-5" />
                      </button>

                      {/* Video Call Button */}
                      <button
                        onClick={() => handleStartCall("video")}
                        className="p-2 text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 rounded-xl transition-all cursor-pointer shadow-sm flex items-center gap-1"
                        title={`Start 1-on-1 HD Video Call with ${activeFriendDetails.displayName}`}
                      >
                        <Video className="w-5 h-5" />
                      </button>

                      {/* Wallpaper Customizer Button */}
                      <button
                        onClick={() => setShowBgModal(true)}
                        className="p-2 text-amber-600 dark:text-amber-400 bg-amber-50/80 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 rounded-xl transition-all cursor-pointer shadow-sm"
                        title="Customize 1-on-1 Chat Wallpaper & Atmosphere"
                      >
                        <Palette className="w-5 h-5" />
                      </button>

                      <button
                        onClick={() => setIsEnlarged(!isEnlarged)}
                        className={`p-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                          isEnlarged 
                            ? 'text-amber-600 bg-amber-100 dark:bg-amber-950/40 ring-2 ring-amber-500 font-bold' 
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        title={isEnlarged ? "Exit Enlarge" : "Enlarge Messages"}
                      >
                        {isEnlarged ? <Minimize2 className="w-5 h-5 text-amber-600 dark:text-amber-400" /> : <Maximize2 className="w-5 h-5" />}
                      </button>
                      <button
                        onClick={() => {
                          if (activeChatId && activeFriendDetails) {
                            handleDeleteChat(activeChatId, activeFriendDetails.displayName);
                          }
                        }}
                        className="p-2 text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-all cursor-pointer"
                        title="Delete Chat History"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => setShowFriendInfoModal(true)}
                        className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                        title="Friend Info"
                      >
                        <Info className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

              {/* MESSAGES SCROLL AREA */}
              <div 
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-slate-50/30 dark:bg-slate-950/20 custom-scrollbar scroll-smooth overscroll-contain relative"
              >
                {visibleMessages.length === 0 ? (
                  <div className="text-center py-16">
                    <Sparkles className="w-10 h-10 text-amber-500/40 mx-auto mb-3" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Start Your Direct Conversation</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                      Say hello to {activeFriendDetails.displayName}! Messages are private and synced in real-time.
                    </p>
                  </div>
                ) : (
                  visibleMessages.map((msg) => {
                    const isMe = msg.senderId === user.uid;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"} group relative`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl transition-all shadow-sm relative ${
                            isEnlarged ? "p-5" : "p-3"
                          } ${
                            isMe
                              ? "bg-amber-500 text-slate-950 rounded-br-xs"
                              : "bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700/60 rounded-bl-xs"
                          }`}
                        >
                          {/* Image Attachment */}
                          {msg.mediaUrl && (
                            <div 
                              onClick={() => setPreviewMediaUrl(msg.mediaUrl || null)}
                              className="relative group/image mb-2 cursor-pointer max-h-60 rounded-xl overflow-hidden"
                              title="Click to enlarge image"
                            >
                              <img
                                src={msg.mediaUrl}
                                alt="Attachment"
                                className="rounded-xl max-h-60 w-full object-cover group-hover/image:scale-105 transition-transform"
                              />
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/image:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-2">
                                <Maximize2 className="w-5 h-5 text-white drop-shadow-md" />
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadImage(msg.mediaUrl!, `attachment-${msg.id}.jpg`);
                                  }}
                                  className="p-2 bg-white/20 hover:bg-white/40 text-white rounded-full backdrop-blur-sm transition-all cursor-pointer"
                                  title="Download Image"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Text Message */}
                          <p className={`${isEnlarged ? "text-base sm:text-lg leading-relaxed" : "text-xs leading-relaxed"} whitespace-pre-wrap break-words font-medium`}>
                            {msg.text}
                          </p>

                          {/* Voice Note Player */}
                          {msg.type === 'voice' && msg.voiceUrl && msg.voiceUrl.startsWith('data:audio') && (
                            <div className="mt-2 pt-1 border-t border-slate-950/10 dark:border-white/10">
                              <audio controls src={msg.voiceUrl} className="w-full h-8 rounded-lg outline-none" />
                            </div>
                          )}

                          {/* Timestamp & Status */}
                          <div className={`flex items-center gap-1 justify-end mt-1 text-[9px] ${isMe ? "text-slate-900/70" : "text-slate-400"}`}>
                            <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {isMe && <CheckCheck className="w-3 h-3 text-slate-950" />}
                          </div>

                          {/* Emoji Reactions display */}
                          {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5 pt-1 border-t border-slate-950/10 dark:border-white/10">
                              {Object.entries(msg.reactions).map(([emoji, uids], rIdx) => (
                                <button
                                  key={`direct-react-${msg.id}-${emoji}-${rIdx}`}
                                  onClick={() => handleToggleReaction(msg.id, emoji)}
                                  className={`px-1.5 py-0.5 text-[10px] rounded-full border transition-all ${
                                    uids.includes(user.uid)
                                      ? "bg-amber-100 border-amber-300 text-amber-900 font-bold"
                                      : "bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-600"
                                  }`}
                                >
                                  {emoji} {uids.length}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Quick Reaction & Delete Action Bar */}
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-0.5 shadow-md">
                          {["👍", "❤️", "😂", "🔥", "💡"].map((emoji, eIdx) => (
                            <button
                              key={`direct-quick-emoji-${msg.id}-${emoji}-${eIdx}`}
                              onClick={() => handleToggleReaction(msg.id, emoji)}
                              className="hover:scale-125 transition-transform text-xs"
                            >
                              {emoji}
                            </button>
                          ))}
                          <button
                            onClick={() => handleDeleteDirectMessage(msg.id)}
                            className="p-1 text-slate-400 hover:text-rose-500 transition-colors border-l border-slate-200 dark:border-slate-700 ml-1 pl-1.5"
                            title="Delete Message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* SCROLL TO BOTTOM BUTTON */}
              <AnimatePresence>
                {showScrollButton && (
                  <motion.button
                    initial={{ opacity: 0, y: 15, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 15, scale: 0.85 }}
                    transition={{ duration: 0.15 }}
                    onClick={scrollToBottom}
                    className="absolute bottom-24 right-6 p-3 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-full shadow-xl hover:shadow-2xl transition-all z-20 flex items-center justify-center gap-1.5 group cursor-pointer active:scale-95 border-2 border-white dark:border-slate-800"
                    title="Scroll to latest messages"
                  >
                    <ArrowDown className="w-5 h-5 group-hover:translate-y-0.5 transition-transform" />
                    <span className="text-xs font-bold pr-1 hidden sm:inline">Latest</span>
                  </motion.button>
                )}
              </AnimatePresence>

              {/* IMAGE PREVIEW BAR */}
              {selectedImage && (
                <div className="p-3 bg-amber-500/10 border-t border-amber-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img src={selectedImage} alt="Preview" className="w-12 h-12 rounded-xl object-cover border border-amber-500/30" />
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">Image attached</span>
                  </div>
                  <button onClick={() => setSelectedImage(null)} className="p-1 text-slate-500 hover:text-rose-500">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* INPUT FORM BAR OR DISCONNECTED BANNER */}
              {!isFriendConnected && activeFriendUid ? (
                <div className="p-4 bg-amber-500/10 border-t border-amber-500/20 text-center">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    🔒 You are no longer connected as friends with {activeFriendDetails?.displayName || "this user"}.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Messaging is disabled. Re-add as a friend to resume chatting.
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage("text");
                    }}
                    className="flex items-center gap-2"
                  >
                    <label className="p-2.5 text-slate-400 hover:text-amber-500 cursor-pointer rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
                      <ImageIcon className="w-5 h-5" />
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>

                    <button
                      type="button"
                      onClick={toggleVoiceNoteRecording}
                      className={`p-2.5 rounded-xl transition-all ${
                        isRecordingVoice 
                          ? "bg-rose-500 text-white animate-pulse" 
                          : "text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                      title={isRecordingVoice ? "Click to send voice note" : "Record voice note"}
                    >
                      <Mic className="w-5 h-5" />
                    </button>

                    <input
                      type="text"
                      placeholder={isRecordingVoice ? `Recording Voice Note... (${recordingTimer}s)` : "Type a direct message..."}
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      disabled={isRecordingVoice}
                      className="flex-1 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white rounded-2xl border border-transparent focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-all"
                    />

                    <button
                      type="submit"
                      disabled={!messageInput.trim() && !selectedImage && !isRecordingVoice}
                      className="p-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold rounded-2xl shadow-md transition-all shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <div className="text-center p-8 max-w-sm">
              <div className="w-16 h-16 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Select a Conversation</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Choose a friend from the left sidebar or click Find Friends to start a private 1-on-1 study chat.
              </p>
            </div>
          )}
        </div>
      );
    })()}
  </div>

      {/* FRIEND INFO MODAL */}
      <AnimatePresence>
        {showFriendInfoModal && activeFriendDetails && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 max-w-md w-full shadow-2xl relative"
            >
              <button
                onClick={() => setShowFriendInfoModal(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center mb-6">
                <div className="w-20 h-20 rounded-3xl bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold text-2xl flex items-center justify-center mx-auto mb-3 overflow-hidden border border-amber-500/30">
                  {activeFriendDetails.photoURL ? (
                    <img src={activeFriendDetails.photoURL} alt={activeFriendDetails.displayName || 'Student'} className="w-full h-full object-cover" />
                  ) : (
                    (activeFriendDetails.displayName?.charAt(0) || 'S').toUpperCase()
                  )}
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeFriendDetails.displayName}</h3>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1">Verified Friend Connection</p>
              </div>

              <div className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl text-xs mb-6">
                <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700/60">
                  <span className="text-slate-500">Status</span>
                  <span className="font-semibold text-slate-900 dark:text-white">Connected 1-on-1</span>
                </div>
                {activeFriendDetails.registrationNumber && (
                  <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700/60">
                    <span className="text-slate-500">Student ID</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{activeFriendDetails.registrationNumber}</span>
                  </div>
                )}
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Security</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Direct Encrypted Session
                  </span>
                </div>
              </div>

              {/* Shared Media Section */}
              <div className="mb-6">
                <div className="flex flex-wrap gap-2 mb-4 border-b border-slate-200 dark:border-slate-800 pb-2">
                  {(['photos', 'links', 'audio', 'documents'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => setActiveMediaTab(tab)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors capitalize ${
                        activeMediaTab === tab
                          ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                
                <div className="h-48 overflow-y-auto pr-2 custom-scrollbar space-y-2">
                  {activeMediaTab === 'photos' && (
                    chatPhotos.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2">
                        {chatPhotos.map(msg => (
                          <div key={msg.id} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 group">
                            <img src={msg.mediaUrl} alt="Shared Photo" className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-center text-slate-400 py-8">No photos shared yet</p>
                    )
                  )}

                  {activeMediaTab === 'links' && (
                    chatLinks.length > 0 ? (
                      <div className="space-y-2">
                        {chatLinks.map(msg => (
                          <div key={msg.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs flex flex-col gap-1">
                            <span className="font-bold text-slate-900 dark:text-white">{msg.senderName}</span>
                            <a href={msg.text.match(/https?:\/\/[^\s]+/)?.[0] || "#"} target="_blank" rel="noopener noreferrer" className="text-amber-600 dark:text-amber-400 truncate hover:underline">
                              {msg.text.match(/https?:\/\/[^\s]+/)?.[0] || "Link"}
                            </a>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-center text-slate-400 py-8">No links shared yet</p>
                    )
                  )}

                  {activeMediaTab === 'audio' && (
                    chatAudio.length > 0 ? (
                      <div className="space-y-2">
                        {chatAudio.map(msg => (
                          <div key={msg.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{msg.senderName}</span>
                            <audio controls src={msg.voiceUrl} className="h-8 w-40" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-center text-slate-400 py-8">No audio shared yet</p>
                    )
                  )}

                  {activeMediaTab === 'documents' && (
                    chatDocs.length > 0 ? (
                      <div className="space-y-2">
                        {chatDocs.map(msg => (
                          <div key={msg.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs flex flex-col gap-1">
                            <span className="font-bold text-slate-900 dark:text-white">{msg.senderName}</span>
                            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                              <span className="p-1.5 bg-white dark:bg-slate-700 rounded-lg"><BookOpen className="w-3.5 h-3.5 text-amber-500" /></span>
                              <span className="font-medium truncate">{msg.noteData?.title || 'Shared Note'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-center text-slate-400 py-8">No documents shared yet</p>
                    )
                  )}
                </div>
              </div>
              
              {/* Personal Chat Background Settings */}
              {(() => {
                const isCustom = Boolean(currentChatBg?.imageUrl || currentChatBg?.bgColor);

                return (
                  <div className="mb-4 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Palette className="w-4 h-4 text-amber-500" />
                        Personal Wallpaper
                      </h4>
                      {isCustom && (
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 rounded-full">
                          Personal
                        </span>
                      )}
                    </div>
                    
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Personalize this 1-on-1 chat with AI art, aesthetic wallpapers, or gradients (visible only on your screen).
                    </p>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setShowFriendInfoModal(false);
                          setShowBgModal(true);
                        }}
                        className="flex-1 py-2.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Brush className="w-3.5 h-3.5" />
                        Customize Wallpaper
                      </button>

                      {isCustom && (
                        <button
                          onClick={handleClearChatBgSettings}
                          className="py-2.5 px-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold transition border border-rose-200 dark:border-rose-800/60"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => {
                    if (activeChatId && activeFriendDetails) {
                      handleDeleteChat(activeChatId, activeFriendDetails.displayName);
                      setShowFriendInfoModal(false);
                    }
                  }}
                  className="flex-1 py-2.5 bg-rose-500/10 hover:bg-rose-500 text-rose-600 hover:text-white dark:text-rose-400 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Chat
                </button>
                {activeFriendUid && (
                  <button
                    onClick={() => {
                      const fDoc = friendships.find(f => f.users.includes(activeFriendUid));
                      if (fDoc && activeFriendDetails) {
                        handleRemoveFriend(fDoc.id, activeFriendDetails.displayName);
                        setShowFriendInfoModal(false);
                      }
                    }}
                    className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Friend
                  </button>
                )}
              </div>

              <button
                onClick={() => setShowFriendInfoModal(false)}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-2xl transition-all"
              >
                Close Profile
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CHAT BACKGROUND CUSTOMIZER MODAL */}
      <AnimatePresence>
        {showBgModal && activeChatId && activeFriendDetails && (
          <ChatBackgroundModal
            title={`Personal Wallpaper for "${activeFriendDetails.displayName}"`}
            subtitle="Personal to your account (only visible to you). Generate with Gemini AI, select aesthetic study templates, or upload from your device"
            currentBgImage={currentChatBg?.imageUrl || ''}
            currentBgColor={currentChatBg?.bgColor || ''}
            currentOverlayOpacity={currentChatBg?.overlayOpacity ?? 0.45}
            currentBlur={currentChatBg?.blur ?? 0}
            onSave={(settings) => {
              handleSaveChatBgSettings(settings);
            }}
            onClear={() => {
              handleClearChatBgSettings();
            }}
            onClose={() => setShowBgModal(false)}
          />
        )}
      </AnimatePresence>
      {/* ENLARGED IMAGE PREVIEW MODAL */}
      <AnimatePresence>
        {previewMediaUrl && (
          <div className="fixed inset-0 z-[250] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in">
            <div className="relative max-w-5xl w-full max-h-[90vh] bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col">
              <div className="p-4 flex items-center justify-between border-b border-slate-800 bg-slate-950">
                <span className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Enlarged Attachment Preview
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownloadImage(previewMediaUrl, 'direct-attachment.jpg')}
                    className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                    title="Download Attachment"
                  >
                    <Download className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setPreviewMediaUrl(null)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4 sm:p-6 flex items-center justify-center overflow-auto max-h-[calc(90vh-80px)] bg-slate-950/50">
                <img
                  src={previewMediaUrl}
                  alt="Preview"
                  className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-xl"
                />
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DirectChatView;
