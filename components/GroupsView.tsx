import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  Send,
  Paperclip,
  Image as ImageIcon,
  BarChart2,
  Mic,
  Check,
  CheckCheck,
  CheckCircle,
  ChevronLeft,
  Copy,
  LogOut,
  Pin,
  MessageSquare,
  X,
  Play,
  Info,
  Trash2,
  Link as LinkIcon,
  Share2,
  UserPlus,
  UserX,
  Globe,
  ExternalLink,
  Lock,
  Clock,
  Settings,
  Shield,
  ShieldCheck,
  MessageSquareOff,
  ArrowDown,
  Maximize2,
  Minimize2,
  QrCode,
  Brush,
  Palette,
  ScanLine,
  AtSign,
  Phone,
  PhoneCall,
  Video,
  Sparkles,
  Download,
  Mail,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from "qrcode.react";
import { auth } from '../firebaseConfig';
import { compressImage } from "../utils/imageUtils";
import {
  StudyGroup,
  GroupMessage,
  GroupMember,
  GroupPoll,
  UserProfile,
  DirectCall,
  GroupCall,
  Friendship,
  DirectChat,
} from '../types';
import { GroupQRModal } from './GroupQRModal';
import { GroupQRScannerModal } from './GroupQRScannerModal';
import { ChatBackgroundModal, ChatBgSettings } from './ChatBackgroundModal';
import Logo from './Logo';
import { startOrJoinGroupCall, subscribeToAllActiveGroupCalls } from '../services/webrtcService';
import {
  createGroupInFirestore,
  updateGroupInFirestore,
  requestJoinGroupInFirestore,
  handleJoinRequestInFirestore,
  subscribeToAllGroups,
  subscribeToGroupMessages,
  sendGroupMessageInFirestore,
  leaveGroupInFirestore,
  toggleGroupMessageReactionInFirestore,
  voteGroupPollInFirestore,
  deleteGroupInFirestore,
  deleteGroupMessageInFirestore,
  updateGroupMemberRoleInFirestore,
  updateGroupMemberMessagingInFirestore,
  updateMemberLastActiveInFirestore,
  acceptGroupInvitationInFirestore,
  declineGroupInvitationInFirestore,
  inviteUserToGroupInFirestore,
  subscribeToUserFriendships,
  subscribeToUserDirectChats,
  searchUsersInFirestore,
  formatGroupSlug,
  getGroupBySlugOrId
} from '../utils/firebaseUtils';
import { NotificationService } from '../services/notificationService';
import { useNotifications } from './NotificationContext';
import { DirectChatView } from './DirectChatView';
import { requestMicrophoneStream, blobToDataUrl } from '../services/audioService';
import { syncBrowserUrl } from '../utils/routeUtils';
import { AppMode } from '../types';
import { safeLocalStorageSet } from '../utils/storageGuard';

interface GroupsViewProps {
  userProfile: UserProfile;
  userUid?: string | null;
  onNavigateToNotes?: () => void;
  onOpenAuthModal?: () => void;
  onActiveGroupChange?: (group: StudyGroup | null) => void;
  onStartDirectCall?: (call: DirectCall) => void;
  onStartOrJoinGroupCall?: (group: StudyGroup, type: 'audio' | 'video') => void;
  activeGroupCall?: GroupCall | null;
}

// Demo groups removed

const DEFAULT_MESSAGES: Record<string, GroupMessage[]> = {};

export const GroupsView: React.FC<GroupsViewProps> = ({
  userProfile,
  userUid,
  onOpenAuthModal,
  onActiveGroupChange,
  onStartDirectCall,
  onStartOrJoinGroupCall,
}) => {
  const { triggerToast, sendNotification } = useNotifications();
  const currentUid = userUid || auth.currentUser?.uid || userProfile?.uid || 'guest_user_' + (userProfile.displayName || 'scholar').toLowerCase().replace(/\s+/g, '_');
  const currentName = userProfile.displayName || 'Scholar User';
  const resolvedDirectUid = userUid || auth.currentUser?.uid || userProfile?.uid || null;
  const directChatUser = useMemo(
    () => (resolvedDirectUid ? { uid: resolvedDirectUid } : null),
    [resolvedDirectUid]
  );

  // Active Group Calls across all study groups
  const [activeGroupCallsMap, setActiveGroupCallsMap] = useState<Record<string, GroupCall>>({});

  useEffect(() => {
    const unsub = subscribeToAllActiveGroupCalls((map) => {
      setActiveGroupCallsMap(map);
    });
    return () => unsub();
  }, []);

  // Main Mode State (Study Groups vs 1-on-1 Friend Chat)
  const [groupsMainTab, setGroupsMainTab] = useState<'groups' | 'direct_chat'>('groups');
  const [targetDirectUser, setTargetDirectUser] = useState<{ uid: string; displayName: string; photoURL?: string } | null>(null);

  // Group States
  const [groups, setGroups] = useState<StudyGroup[]>(() => {
    try {
      const saved = localStorage.getItem('sjtutor_groups_cache');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeGroupId, setActiveGroupId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname.startsWith('/groups/') || pathname.startsWith('/group/')) {
        const rawSlug = pathname.startsWith('/groups/') ? pathname.substring(8).replace(/\/$/, '') : pathname.substring(7).replace(/\/$/, '');
        if (rawSlug) return rawSlug;
      }
    }
    return localStorage.getItem('sjtutor_active_group_id') || '';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'my' | 'explore'>('my');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const recentlyCreatedGroupRef = useRef<{ group: StudyGroup; expiresAt: number } | null>(null);
  const [showJoinByIdModal, setShowJoinByIdModal] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joiningById, setJoiningById] = useState(false);
  const [inviteRegId, setInviteRegId] = useState('');
  const [inviting, setInviting] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const [isEnlarged, setIsEnlarged] = useState(false);
  const [showQRPassModal, setShowQRPassModal] = useState(false);
  const [showQRScannerModal, setShowQRScannerModal] = useState(false);
  const [showBgModal, setShowBgModal] = useState(false);
  const [previewMediaUrl, setPreviewMediaUrl] = useState<string | null>(null);

  // Message States
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [replyingTo, setReplyingTo] = useState<GroupMessage | null>(null);

  // Mention States
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);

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
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);

  // Attachment Modal Forms
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  // Audio voice recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingTimerRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);

  // Personal Group Wallpapers (Personal to this user, not shared with other group members)
  const [personalGroupBgs, setPersonalGroupBgs] = useState<Record<string, ChatBgSettings>>(() => {
    try {
      const storageKey = `sjtutor_personal_group_bg_${userProfile?.uid || currentUid || 'guest'}`;
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Reload personal wallpapers if current user changes
  useEffect(() => {
    try {
      const storageKey = `sjtutor_personal_group_bg_${currentUid}`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setPersonalGroupBgs(JSON.parse(saved));
      }
    } catch (e) {
      console.warn("Failed to load personal group backgrounds", e);
    }
  }, [currentUid]);

  const currentGroupBg = activeGroupId ? personalGroupBgs[activeGroupId] : undefined;

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Helper check for membership
  const isMemberOf = (g: StudyGroup) =>
    Boolean(g.members && (!!g.members[currentUid] || (userUid && !!g.members[userUid])));

  // Helper check for pending invitation
  const isInvitedTo = (g: StudyGroup) =>
    Boolean(g.invitedMembers && (!!g.invitedMembers[currentUid] || (userUid && !!g.invitedMembers[userUid])));

  // Active group object
  const activeGroup = groups.find((g) => g.id === activeGroupId) || null;
  const isMemberOfActive = activeGroup ? isMemberOf(activeGroup) : false;
  const isInvitedToActive = activeGroup ? isInvitedTo(activeGroup) : false;

  // Helper check for active / online status (active currently or within last 5 minutes = 300,000 ms)
  const isMemberOnline = (m?: GroupMember) => {
    if (!m) return false;
    if (m.uid === currentUid || (userUid && m.uid === userUid)) return true;
    if (m.lastActive && Date.now() - m.lastActive <= 5 * 60 * 1000) return true;
    return false;
  };

  const onlineMembersCount = useMemo(() => {
    if (!activeGroup?.members) return 0;
    return Object.values(activeGroup.members).filter((m) => isMemberOnline(m)).length;
  }, [activeGroup?.members, currentUid, userUid]);

  const isOwner = Boolean(
    activeGroup && (activeGroup.createdBy === currentUid || (userUid && activeGroup.createdBy === userUid))
  );
  const isAdmin = Boolean(
    isOwner ||
      (activeGroup?.members &&
        (activeGroup.members[currentUid]?.role === 'admin' ||
          (userUid && activeGroup.members[userUid]?.role === 'admin')))
  );
  const isPostingRestricted = Boolean(activeGroup?.onlyAdminsCanPost && !isAdmin);

  const isMuted = Boolean(activeGroup?.members[currentUid]?.canMessage === false);

  // Mention Suggestions Candidate List
  const mentionCandidates = useMemo(() => {
    if (!activeGroup || !activeGroup.members) return [];
    const q = mentionQuery.toLowerCase().trim();

    const everyoneOption = {
      type: 'all' as const,
      id: 'everyone',
      displayName: 'everyone',
      subtitle: `Notify all ${activeGroup.memberCount || Object.keys(activeGroup.members).length} members in this group`,
      role: 'all' as const,
      isMe: false,
      isOnline: true,
    };

    const allOption = {
      type: 'all' as const,
      id: 'all',
      displayName: 'all',
      subtitle: `Mention all group members`,
      role: 'all' as const,
      isMe: false,
      isOnline: true,
    };

    const memberList = Object.values(activeGroup.members).map((m) => ({
      type: 'member' as const,
      id: m.uid,
      displayName: m.displayName || 'Scholar',
      subtitle: m.role === 'admin' ? 'Group Admin' : 'Group Member',
      photoURL: m.photoURL,
      role: m.role,
      isMe: m.uid === currentUid,
      isOnline: isMemberOnline(m),
    }));

    const results: Array<{
      type: 'all' | 'member';
      id: string;
      displayName: string;
      subtitle: string;
      role: string;
      isMe: boolean;
      photoURL?: string;
      isOnline?: boolean;
    }> = [];

    if (!q || 'everyone'.startsWith(q) || 'all'.startsWith(q)) {
      results.push(everyoneOption);
      if (q && 'all'.startsWith(q) && q !== 'everyone') {
        results.push(allOption);
      }
    }

    const filteredMembers = memberList.filter((m) =>
      (m.displayName || '').toLowerCase().includes(q) || (m.role || '').toLowerCase().includes(q)
    );

    results.push(...filteredMembers);
    return results;
  }, [activeGroup, mentionQuery, currentUid]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputText(val);

    const cursorPos = e.target.selectionStart ?? val.length;
    const textBeforeCursor = val.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');

    if (lastAtIndex !== -1) {
      const isValidStart = lastAtIndex === 0 || /\s/.test(textBeforeCursor[lastAtIndex - 1]);
      const queryText = textBeforeCursor.slice(lastAtIndex + 1);
      const isValidQuery = !/[\r\n]/.test(queryText) && queryText.length <= 30;

      if (isValidStart && isValidQuery) {
        setShowMentionMenu(true);
        setMentionQuery(queryText);
        setSelectedMentionIndex(0);
        return;
      }
    }
    setShowMentionMenu(false);
    setMentionQuery('');
  };

  const insertMention = (candidate: { displayName: string; type: 'all' | 'member' }) => {
    const input = inputRef.current;
    const cursorPos = input?.selectionStart ?? inputText.length;
    const textBeforeCursor = inputText.slice(0, cursorPos);
    const textAfterCursor = inputText.slice(cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');

    const mentionTag = `@${candidate.displayName} `;

    if (lastAtIndex !== -1) {
      const prefix = textBeforeCursor.slice(0, lastAtIndex);
      const newText = prefix + mentionTag + textAfterCursor;
      setInputText(newText);
      setShowMentionMenu(false);
      setMentionQuery('');

      setTimeout(() => {
        if (input) {
          input.focus();
          const newPos = prefix.length + mentionTag.length;
          input.setSelectionRange(newPos, newPos);
        }
      }, 10);
    } else {
      const newText = inputText ? (inputText.endsWith(' ') ? `${inputText}${mentionTag}` : `${inputText} ${mentionTag}`) : mentionTag;
      setInputText(newText);
      setShowMentionMenu(false);
      setMentionQuery('');
      setTimeout(() => {
        if (input) {
          input.focus();
          const newPos = newText.length;
          input.setSelectionRange(newPos, newPos);
        }
      }, 10);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showMentionMenu && mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected = mentionCandidates[selectedMentionIndex] || mentionCandidates[0];
        if (selected) {
          insertMention(selected);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowMentionMenu(false);
        return;
      }
    }
  };

  // Persist active group selection
  useEffect(() => {
    if (activeGroupId && activeGroup) {
      safeLocalStorageSet('sjtutor_active_group_id', activeGroupId);
      const slug = activeGroup.slug || formatGroupSlug(activeGroup.name || activeGroup.id);
      syncBrowserUrl(AppMode.GROUPS, {
        groupSlug: slug,
        customTitle: `${activeGroup.name} - Study Group | SJ Tutor AI`,
      });
      onActiveGroupChange?.(activeGroup);
    }
  }, [activeGroupId, activeGroup, onActiveGroupChange]);

  const handleSelectGroup = (group: StudyGroup) => {
    setGroupsMainTab('groups');
    setActiveGroupId(group.id);
    setShowMobileChat(true);
    safeLocalStorageSet('sjtutor_active_group_id', group.id);
    const slug = group.slug || formatGroupSlug(group.name || group.id);
    syncBrowserUrl(AppMode.GROUPS, {
      groupSlug: slug,
      customTitle: `${group.name} - Study Group | SJ Tutor AI`,
    });
    onActiveGroupChange?.(group);
  };

  // Auto-select active group based on membership
  useEffect(() => {
    if (groups.length === 0) return;

    const myJoined = groups.filter(isMemberOf);

    setActiveGroupId((prev) => {
      // 0. Keep a freshly created group pinned during initial sync
      const pending = recentlyCreatedGroupRef.current;
      if (pending && Date.now() < pending.expiresAt && prev === pending.group.id) {
        return pending.group.id;
      }

      // 1. If prev is set and matches any group by id or slug, keep it
      if (prev) {
        const matched = groups.find((g) => g.id === prev || g.slug === prev || formatGroupSlug(g.name) === prev);
        if (matched) return matched.id;
      }

      // 2. Check URL for group slug
      if (typeof window !== 'undefined') {
        const pathname = window.location.pathname.toLowerCase();
        if (pathname.startsWith('/groups/') || pathname.startsWith('/group/')) {
          const rawSlug = pathname.startsWith('/groups/') ? pathname.substring(8).replace(/\/$/, '') : pathname.substring(7).replace(/\/$/, '');
          if (rawSlug) {
            const matchedByUrl = groups.find((g) => g.id === rawSlug || g.slug === rawSlug || formatGroupSlug(g.name) === rawSlug);
            if (matchedByUrl) return matchedByUrl.id;
          }
        }
      }

      // 3. Check cached active group if user is a member
      const cached = localStorage.getItem('sjtutor_active_group_id');
      if (cached && myJoined.some((g) => g.id === cached)) {
        return cached;
      }

      // 4. Default to first joined group if available
      if (myJoined.length > 0) {
        return myJoined[0].id;
      }

      // 5. If user has not joined any group, clear activeGroupId so unjoined group is not auto-selected
      return '';
    });
  }, [groups, currentUid, userUid]);

  // 1. Subscribe to Firestore Groups
  useEffect(() => {
    const unsubscribe = subscribeToAllGroups((firestoreGroups) => {
      if (Array.isArray(firestoreGroups)) {
        const pending = recentlyCreatedGroupRef.current;
        let mergedGroups = firestoreGroups;
        if (pending && Date.now() < pending.expiresAt) {
          const existsInSnap = firestoreGroups.some((g) => g.id === pending.group.id);
          if (existsInSnap) {
            recentlyCreatedGroupRef.current = null;
          } else {
            mergedGroups = [pending.group, ...firestoreGroups];
          }
        } else if (pending) {
          recentlyCreatedGroupRef.current = null;
        }

        setGroups(mergedGroups);
        safeLocalStorageSet('sjtutor_groups_cache', JSON.stringify(mergedGroups));

        // Sync activeGroupId based on availability across all devices
        setActiveGroupId((prev) => {
          if (prev && mergedGroups.some((g) => g.id === prev)) return prev;
          const myJoined = mergedGroups.filter((g) => g.members && (!!g.members[currentUid] || (userUid && !!g.members[userUid])));
          if (myJoined.length > 0) return myJoined[0].id;
          return '';
        });
      }
    });

    return () => unsubscribe();
  }, [currentUid, userUid]);

  // 2. Subscribe to Firestore Messages for active group or use local state
  useEffect(() => {
    if (!activeGroupId) return;

    // First load default local fallback messages for group if cached
    const cachedLocal = localStorage.getItem(`group_msgs_${activeGroupId}`);
    if (cachedLocal) {
      try {
        setMessages(JSON.parse(cachedLocal));
      } catch {
        setMessages(DEFAULT_MESSAGES[activeGroupId] || []);
      }
    } else {
      setMessages(DEFAULT_MESSAGES[activeGroupId] || []);
    }

    const unsubscribe = subscribeToGroupMessages(activeGroupId, (realtimeMsgs) => {
      if (realtimeMsgs) {
        setMessages(realtimeMsgs);
        try {
          localStorage.setItem(`group_msgs_${activeGroupId}`, JSON.stringify(realtimeMsgs));
        } catch (e) { console.warn('Msg cache error', e); }
      }
    });

    return () => unsubscribe();
  }, [activeGroupId]);

  // Join Group by ID or Link or Code
  const handleJoinGroupById = async (groupIdOrCode?: string) => {
    const rawInput = (groupIdOrCode || joinInput).trim();
    if (!rawInput) return;

    let targetId = rawInput;
    if (rawInput.includes("http://") || rawInput.includes("https://") || rawInput.includes("/")) {
      try {
        const url = new URL(rawInput, window.location.origin);
        const params = new URLSearchParams(url.search);
        const fromParam = params.get("groupId") || params.get("groupInvite") || params.get("invite") || params.get("slug");
        if (fromParam) {
          targetId = fromParam;
        } else {
          const pathSegments = url.pathname.split("/").filter(Boolean);
          if (pathSegments.length > 0) {
            targetId = pathSegments[pathSegments.length - 1];
          }
        }
      } catch {
        const match = rawInput.match(/(?:groupId|groupInvite|invite|slug)=([^&]+)/);
        if (match) {
          targetId = match[1];
        } else {
          const parts = rawInput.split("/").filter(Boolean);
          if (parts.length > 0) targetId = parts[parts.length - 1];
        }
      }
    }

    setJoiningById(true);
    try {
      const targetGroupData = await getGroupBySlugOrId(targetId);

      if (!targetGroupData) {
        triggerToast("Group Not Found", `No group found with ID, Slug, or Link "${targetId}".`, "Important Alerts");
        return;
      }

      const groupToJoin = targetGroupData;
      const isMember = groupToJoin.members && !!groupToJoin.members[currentUid];

      if (isMember) {
        setActiveGroupId(groupToJoin.id);
        setActiveTab('my');
        setShowMobileChat(true);
        triggerToast('Already Joined! 🎉', `You are already a member of "${groupToJoin.name}". Opened chat.`, 'Important Alerts');
      } else {
        // Enforce admin approval requirement: users cannot join without group admin approval
        const alreadyRequested = groupToJoin.joinRequests && !!groupToJoin.joinRequests[currentUid];
        if (alreadyRequested) {
          setActiveGroupId(groupToJoin.id);
          setActiveTab('explore');
          setShowMobileChat(true);
          triggerToast('Request Pending ⏳', `You have already requested to join "${groupToJoin.name}". Waiting for group admin approval.`, 'Important Alerts');
        } else {
          const userReq = {
            uid: currentUid,
            displayName: currentName,
            photoURL: userProfile.photoURL || '',
          };

          const sentOk = await requestJoinGroupInFirestore(groupToJoin.id, userReq);
          if (!sentOk) {
            triggerToast('Request Failed', `Could not send join request to "${groupToJoin.name}". Please check your connection and try again.`, 'Important Alerts');
            return;
          }

          if (groupToJoin.createdBy) {
            await sendNotification(
              'New Join Request 📩',
              `${currentName} requested to join your group "${groupToJoin.name}". Please review and approve in Group Settings.`,
              'Important Alerts',
              groupToJoin.createdBy,
              undefined,
              {
                type: 'group_join_request',
                groupId: groupToJoin.id,
                requesterUid: currentUid,
                requesterName: currentName
              }
            );
          }

          const updatedReqs = {
            ...(groupToJoin.joinRequests || {}),
            [currentUid]: {
              uid: currentUid,
              displayName: currentName,
              photoURL: userProfile.photoURL || '',
              requestedAt: Date.now()
            }
          };
          const updatedGroup = {
            ...groupToJoin,
            joinRequests: updatedReqs,
          };

          setGroups((prev) => {
            const exists = prev.some((g) => g.id === groupToJoin.id);
            if (exists) {
              return prev.map((g) => (g.id === groupToJoin.id ? updatedGroup : g));
            }
            return [updatedGroup, ...prev];
          });

          setActiveGroupId(groupToJoin.id);
          setActiveTab('explore');
          setShowMobileChat(true);
          triggerToast('Join Request Sent! 📩', `Your request to join "${groupToJoin.name}" was sent to the group admin. You will be able to message once approved.`, 'Important Alerts');
        }
      }

      setJoinInput('');
      setShowJoinByIdModal(false);
    } catch (err: any) {
      console.error('Error joining group by ID:', err);
      triggerToast('Join Error', 'Failed to join group. Please check ID and try again.', 'Important Alerts');
    } finally {
      setJoiningById(false);
    }
  };

  // Auto scroll on new messages
  useEffect(() => {
    if (!showScrollButton) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Reset scroll and scroll to bottom when switching groups
  useEffect(() => {
    setShowScrollButton(false);
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }, 60);
    return () => clearTimeout(timer);
  }, [activeGroupId]);

  // Periodic heartbeat to keep user's active status updated in Firestore for the active group
  useEffect(() => {
    if (!activeGroupId || !currentUid || currentUid === 'guest') return;
    updateMemberLastActiveInFirestore(activeGroupId, currentUid);

    const interval = setInterval(() => {
      updateMemberLastActiveInFirestore(activeGroupId, currentUid);
    }, 2 * 60 * 1000); // every 2 minutes

    return () => clearInterval(interval);
  }, [activeGroupId, currentUid]);

  // Handle Send Text Message
  const handleSendMessage = async (textToSend?: string, typeOverride?: 'text' | 'image' | 'poll' | 'voice', extraData?: any) => {
    if (!activeGroup || !isMemberOfActive) {
      triggerToast('Cannot Send Message 🔒', 'You cannot send messages without joining this group and receiving approval from the group admin.', 'Important Alerts');
      return;
    }
    if (isPostingRestricted) {
      triggerToast('Posting Restricted 🔒', 'Only group admins can send messages in this group.', 'Important Alerts');
      return;
    }
    if (isMuted && !isAdmin) {
      triggerToast('Muted 🔇', 'You have been muted by an admin.', 'Important Alerts');
      return;
    }

    const finalText = textToSend || inputText;
    if (!finalText.trim() && typeOverride !== 'image' && typeOverride !== 'poll' && typeOverride !== 'voice') return;

    const messageType = typeOverride || 'text';
    const newMsg: GroupMessage = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      groupId: activeGroupId,
      senderId: currentUid,
      senderName: currentName,
      text: finalText.trim(),
      timestamp: Date.now(),
      type: messageType,
      reactions: {},
      status: 'delivered'
    };

    if (userProfile.photoURL) {
      newMsg.senderAvatar = userProfile.photoURL;
    }
    if (replyingTo) {
      newMsg.replyTo = { id: replyingTo.id, senderName: replyingTo.senderName, text: replyingTo.text };
    }
    if (extraData && typeof extraData === 'object') {
      Object.assign(newMsg, extraData);
    }

    // Optimistically update local message list
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    setInputText('');
    setShowMentionMenu(false);
    setMentionQuery('');
    setReplyingTo(null);
    setShowAttachmentMenu(false);

    try {
      localStorage.setItem(`group_msgs_${activeGroupId}`, JSON.stringify(updatedMessages));
    } catch (e) { console.warn('Storage warn', e); }

    // Sync to Firestore
    const sentOk = await sendGroupMessageInFirestore(activeGroupId, newMsg);
    if (!sentOk) {
      triggerToast('Sync Issue ⚠️', 'Failed to deliver message to group server. Retrying...', 'Important Alerts');
    }

    // Handle @mentions notifications
    if (activeGroup && activeGroup.members && finalText) {
      const isMentionAll = /\b@(everyone|all)\b/i.test(finalText);
      
      Object.values(activeGroup.members).forEach((member) => {
        if (member.uid === currentUid) return;

        let shouldNotify = false;
        let notifTitle = '';
        
        if (isMentionAll) {
          shouldNotify = true;
          notifTitle = `📢 ${currentName} mentioned @everyone`;
        } else if (member.displayName) {
          const escapedName = member.displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(`@${escapedName}\\b`, 'i');
          if (regex.test(finalText)) {
            shouldNotify = true;
            notifTitle = `🔔 ${currentName} mentioned you`;
          }
        }

        if (shouldNotify) {
          sendNotification(
            notifTitle,
            `In ${activeGroup.name}: "${finalText.length > 70 ? finalText.slice(0, 70) + '...' : finalText}"`,
            'Important Alerts',
            member.uid,
            undefined,
            {
              type: 'group_mention',
              groupId: activeGroup.id,
              groupName: activeGroup.name,
              senderName: currentName
            }
          ).catch((e) => console.warn('Failed to send mention notification:', e));
        }
      });
    }

    // Update group last message snippet
    setGroups((prev) =>
      prev.map((g) =>
        g.id === activeGroupId
          ? {
              ...g,
              updatedAt: Date.now(),
              lastMessage: {
                text: finalText || (messageType === 'poll' ? '📊 New Poll' : messageType === 'image' ? '📷 Image Attachment' : '🎤 Voice Note'),
                senderName: currentName,
                timestamp: Date.now()
              }
            }
          : g
      )
    );
  };

  // Helper to render text with clickable URLs and @mentions
  const renderMessageWithMentionsAndLinks = (text: string, isMe: boolean, group?: StudyGroup | null) => {
    if (!text) return null;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urlParts = text.split(urlRegex);

    // Extract member names for exact matching
    const memberNames: string[] = [];
    if (group?.members) {
      Object.values(group.members).forEach((m) => {
        if (m.displayName && m.displayName.trim()) {
          memberNames.push(m.displayName.trim());
        }
      });
    }
    memberNames.sort((a, b) => b.length - a.length);

    const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const customNamesPattern = memberNames.length > 0 ? memberNames.map(escapeRegex).join('|') : '';

    const mentionPatternStr = customNamesPattern
      ? `(@everyone\\b|@all\\b|@(?:${customNamesPattern})\\b|@[a-zA-Z0-9_-]+)`
      : `(@everyone\\b|@all\\b|@[a-zA-Z0-9_-]+)`;

    const mentionRegex = new RegExp(mentionPatternStr, 'gi');

    return urlParts.map((urlPart, urlIndex) => {
      if (urlPart.match(urlRegex)) {
        return (
          <a
            key={`url-${urlIndex}-${urlPart.slice(0, 15)}`}
            href={urlPart}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 font-bold underline break-all transition-opacity hover:opacity-80 ${
              isMe ? 'text-amber-200 hover:text-white' : 'text-indigo-600 dark:text-indigo-400'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <span>{urlPart}</span>
            <ExternalLink className="w-3 h-3 shrink-0 inline" />
          </a>
        );
      }

      const mentionParts = urlPart.split(mentionRegex);

      return (
        <React.Fragment key={`text-block-${urlIndex}`}>
          {mentionParts.map((part, mIndex) => {
            if (!part) return null;
            if (part.startsWith('@')) {
              const cleanMention = part.slice(1).trim().toLowerCase();
              const isAllMention = cleanMention === 'everyone' || cleanMention === 'all';
              const isMeMention =
                !isAllMention &&
                (cleanMention === currentName.toLowerCase() ||
                  (userProfile.displayName && cleanMention === userProfile.displayName.toLowerCase()));

              if (isAllMention) {
                return (
                  <span
                    key={`mention-all-${urlIndex}-${mIndex}`}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-black mx-0.5 align-baseline shadow-xs border ${
                      isMe
                        ? 'bg-amber-300 text-amber-950 border-amber-400'
                        : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/80'
                    }`}
                    title="Mentions all members in this group"
                  >
                    <Users className="w-3 h-3 shrink-0 inline" />
                    <span>{part}</span>
                  </span>
                );
              }

              if (isMeMention) {
                return (
                  <span
                    key={`mention-me-${urlIndex}-${mIndex}`}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs font-black mx-0.5 align-baseline shadow-xs border ring-1 ${
                      isMe
                        ? 'bg-amber-300 text-amber-950 border-amber-400 ring-amber-400'
                        : 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-200 border-indigo-300 dark:border-indigo-600 ring-indigo-400/40'
                    }`}
                    title="You were mentioned!"
                  >
                    <AtSign className="w-3 h-3 shrink-0 inline text-indigo-600 dark:text-indigo-400" />
                    <span>{part}</span>
                  </span>
                );
              }

              return (
                <span
                  key={`mention-other-${urlIndex}-${mIndex}`}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-xs font-semibold mx-0.5 align-baseline border ${
                    isMe
                      ? 'bg-primary-700/70 text-white border-primary-500/50'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <AtSign className="w-3 h-3 shrink-0 inline opacity-60" />
                  <span>{part}</span>
                </span>
              );
            }

            return <React.Fragment key={`sub-${urlIndex}-${mIndex}`}>{part}</React.Fragment>;
          })}
        </React.Fragment>
      );
    });
  };

  // Delete Group (Owner only)
  const handleDeleteGroup = async (group: StudyGroup) => {
    const isGroupOwner = group.createdBy === currentUid || (userUid && group.createdBy === userUid);
    if (!isGroupOwner) {
      triggerToast('Access Denied', 'Only the group owner can delete this group.', 'Important Alerts');
      return;
    }

    setShowGroupInfo(false);

    // Immediate local cleanup on deleting device
    setGroups((prev) => {
      const remaining = prev.filter((g) => g.id !== group.id);
      try {
        localStorage.setItem('sjtutor_groups_cache', JSON.stringify(remaining));
      } catch (e) { console.warn('Cache error', e); }
      return remaining;
    });

    if (activeGroupId === group.id) {
      localStorage.removeItem('sjtutor_active_group_id');
      const remainingJoined = groups.filter((g) => g.id !== group.id && isMemberOf(g));
      setActiveGroupId(remainingJoined.length > 0 ? remainingJoined[0].id : '');
      setShowMobileChat(false);
    }

    // Delete doc and subcollection in Firestore (triggers real-time snapshot on all connected devices)
    const success = await deleteGroupInFirestore(group.id);
    if (success) {
      triggerToast('Group Deleted 🗑️', `"${group.name}" was permanently deleted.`, 'Important Alerts');
    } else {
      triggerToast('Delete Failed', 'Failed to delete group from server. Please try again.', 'Important Alerts');
    }
  };

  // Owner/Admin: Remove a member from the group
  const handleRemoveMember = async (group: StudyGroup, memberUid: string, memberName: string) => {
    // 1. Remove in Firestore
    const success = await leaveGroupInFirestore(group.id, memberUid);

    // 2. Update local state
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const updatedMembers = { ...g.members };
        Object.keys(updatedMembers).forEach((key) => {
          if (key === memberUid || updatedMembers[key]?.uid === memberUid) {
            delete updatedMembers[key];
          }
        });
        const newCount = Object.keys(updatedMembers).length;
        return {
          ...g,
          members: updatedMembers,
          memberCount: newCount,
        };
      })
    );

    if (success) {
      triggerToast('Member Removed 👤', `${memberName} was removed from "${group.name}".`, 'Important Alerts');
    } else {
      triggerToast('Removal Failed', 'Could not remove member. Please try again.', 'Important Alerts');
    }
  };

  // Join or Leave Group
  const handleToggleJoinGroup = async (group: StudyGroup) => {
    const isMember = group.members && Object.values(group.members).some((m) => m.uid === currentUid || (userUid && m.uid === userUid) || group.members?.[currentUid] !== undefined);
    
    if (isMember) {
      // Owner cannot leave group
      const isGroupOwner = group.createdBy === currentUid || (userUid && group.createdBy === userUid);
      if (isGroupOwner) {
        triggerToast('Action Not Allowed', 'The owner cannot leave the group. You can delete the group instead.', 'Important Alerts');
        return;
      }

      // Leave group (User only)
      await leaveGroupInFirestore(group.id, currentUid);
      if (userUid && userUid !== currentUid) {
        await leaveGroupInFirestore(group.id, userUid);
      }

      const updatedMembers = { ...group.members };
      Object.keys(updatedMembers).forEach((key) => {
        if (key === currentUid || key === userUid || updatedMembers[key]?.uid === currentUid || (userUid && updatedMembers[key]?.uid === userUid)) {
          delete updatedMembers[key];
        }
      });

      const newMemberCount = Object.keys(updatedMembers).length;

      setGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, members: updatedMembers, memberCount: newMemberCount } : g))
      );

      // If leaving current active group, switch active group to another remaining joined group or reset
      if (activeGroupId === group.id) {
        const remainingJoined = groups.filter((g) => g.id !== group.id && g.members && Object.values(g.members).some((m) => m.uid === currentUid || (userUid && m.uid === userUid)));
        if (remainingJoined.length > 0) {
          setActiveGroupId(remainingJoined[0].id);
        } else {
          const remainingAny = groups.filter((g) => g.id !== group.id);
          setActiveGroupId(remainingAny.length > 0 ? remainingAny[0].id : '');
        }
        setShowMobileChat(false);
      }

      setShowGroupInfo(false);
      triggerToast('Left Group', `You have left "${group.name}".`, 'Important Alerts');
    } else {
      // Admin approval is strictly required to join any study group
      handleRequestToJoinGroup(group);
    }
  };

  // Toggle Message Reaction
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const reactions = msg.reactions || {};
        const users = reactions[emoji] || [];
        const hasReacted = users.includes(currentUid);
        const newUsers = hasReacted ? users.filter((u) => u !== currentUid) : [...users, currentUid];

        const nextReactions = { ...reactions };
        if (newUsers.length === 0) delete nextReactions[emoji];
        else nextReactions[emoji] = newUsers;

        return { ...msg, reactions: nextReactions };
      })
    );

    await toggleGroupMessageReactionInFirestore(activeGroupId, messageId, emoji, currentUid);
  };

  // Poll Vote Handling
  const handleVotePoll = async (messageId: string, optionId: string) => {
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId || !msg.pollData) return msg;
        const poll = { ...msg.pollData };
        poll.options = poll.options.map((opt) => {
          if (opt.id === optionId) {
            const hasVoted = opt.votes.includes(currentUid);
            return {
              ...opt,
              votes: hasVoted ? opt.votes.filter((u) => u !== currentUid) : [...opt.votes, currentUid]
            };
          } else if (!poll.allowMultiple) {
            return { ...opt, votes: opt.votes.filter((u) => u !== currentUid) };
          }
          return opt;
        });
        return { ...msg, pollData: poll };
      })
    );

    await voteGroupPollInFirestore(activeGroupId, messageId, optionId, currentUid);
  };

  // Create New Poll Submit
  const handleCreatePollSubmit = () => {
    if (!pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2) {
      alert('Please enter a poll question and at least two valid options.');
      return;
    }

    const newPoll: GroupPoll = {
      question: pollQuestion.trim(),
      options: pollOptions
        .filter((o) => o.trim())
        .map((text, idx) => ({ id: 'opt_' + idx + '_' + Date.now(), text: text.trim(), votes: [] })),
      createdBy: currentUid
    };

    handleSendMessage(`📊 Poll: ${pollQuestion}`, 'poll', { pollData: newPoll });

    setPollQuestion('');
    setPollOptions(['', '']);
    setShowPollCreator(false);
  };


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

  // Image Attachment Submit
  const handleCreateImageSubmit = () => {
    if (!selectedImage) return;
    handleSendMessage(`📷 Image Attachment`, 'image', { mediaUrl: selectedImage });
    setSelectedImage(null);
    setShowImageModal(false);
  };

  // Voice Note Recording
  const startVoiceRecording = async () => {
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
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.error('Failed to start group voice recording:', err);
      triggerToast('Microphone Notice', err.message || 'Please allow microphone access to record voice notes.', 'Important Alerts');
    }
  };

  const stopVoiceRecordingAndSend = async () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecordingVoice(false);

    let voiceUrl = '';
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        await new Promise<void>((resolve) => {
          if (!mediaRecorderRef.current) return resolve();
          mediaRecorderRef.current.onstop = () => resolve();
          mediaRecorderRef.current.stop();
        });
      } catch (e) {
        console.warn('Group voice recorder stop error:', e);
      }
    }

    if (audioChunksRef.current.length > 0) {
      const mimeType = mediaRecorderRef.current?.mimeType || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: mimeType });
      if (blob.size > 200) {
        try {
          voiceUrl = await blobToDataUrl(blob);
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
    handleSendMessage(`🎤 Voice Note (${recordingSeconds || 3}s)`, 'voice', { voiceUrl });
    setRecordingSeconds(0);
  };

  // Start or Join Group Live Audio / Video Call
  const handleStartOrJoinGroupCall = async (group: StudyGroup, type: 'audio' | 'video') => {
    if (!isMemberOf(group)) {
      triggerToast('Members Only 🔒', 'You must be an approved group member to join live study rooms.', 'Important Alerts');
      return;
    }
    if (!userUid) {
      onOpenAuthModal?.();
      return;
    }

    try {
      await startOrJoinGroupCall(
        group.id,
        group.name,
        {
          uid: currentUid,
          displayName: currentName,
          photoURL: userProfile.photoURL || '',
        },
        type
      );

      // Post system message in group
      handleSendMessage(`🎙️ Started a Group Study ${type === 'video' ? 'Video' : 'Voice'} Call • Click Join Call above!`, 'text');

      if (onStartOrJoinGroupCall) {
        onStartOrJoinGroupCall(group, type);
      }

      triggerToast(
        `Joined Live Study Room! 🎙️`,
        `Connected to ${group.name} group ${type === 'video' ? 'video' : 'voice'} lounge.`,
        'Important Alerts'
      );
    } catch (e) {
      console.error('Failed to start/join group call:', e);
      triggerToast('Call Error', 'Could not access group audio/video lounge.', 'Important Alerts');
    }
  };

  // Render group avatar icon helper
  const renderGroupIcon = (group: Partial<StudyGroup>, sizeClass = "w-11 h-11 text-xl") => {
    if (group.iconUrl) {
      return (
        <img
          src={group.iconUrl}
          alt={group.name || 'Group'}
          className={`${sizeClass} rounded-2xl object-cover border border-slate-200/50 dark:border-slate-700 shadow-sm flex-shrink-0`}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-2xl bg-gradient-to-br ${
          group.bgColor || 'from-primary-500 to-amber-600'
        } flex items-center justify-center text-white shadow-md flex-shrink-0`}
      >
        <span>{group.iconEmoji || '📚'}</span>
      </div>
    );
  };

  // Create New Group States
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupSubject, setNewGroupSubject] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [newGroupEmoji, setNewGroupEmoji] = useState('📚');
  const [newGroupIconType, setNewGroupIconType] = useState<'emoji' | 'url' | 'file'>('emoji');
  const [newGroupIconUrl, setNewGroupIconUrl] = useState('');
  const [newGroupColor] = useState('from-primary-500 to-amber-600');
  const [newGroupIsPublic, setNewGroupIsPublic] = useState(true);

  // Group Creation Member Selection States
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<Record<string, { uid: string; displayName: string; photoURL?: string; isFriend: boolean }>>({});
  const [memberPickerTab, setMemberPickerTab] = useState<'friends' | 'all_members'>('friends');
  const [memberPickerSearch, setMemberPickerSearch] = useState('');
  const [friendsList, setFriendsList] = useState<{
    uid: string;
    displayName: string;
    photoURL?: string;
    email?: string;
    sjTutorId?: string;
    registrationNumber?: string;
    institution?: string;
  }[]>([]);
  const [appUsersList, setAppUsersList] = useState<{ uid: string; displayName: string; photoURL?: string; email?: string; sjTutorId?: string; registrationNumber?: string; institution?: string }[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [rawFriendships, setRawFriendships] = useState<Friendship[]>([]);
  const [rawDirectChats, setRawDirectChats] = useState<DirectChat[]>([]);

  const refreshAppUsersList = () => {
    if (!currentUid) return;
    setLoadingMembers(true);
    searchUsersInFirestore('', currentUid)
      .then((users) => {
        setAppUsersList(users || []);
        setLoadingMembers(false);
      })
      .catch((e) => {
        console.warn('Error loading app users for group creation:', e);
        setLoadingMembers(false);
      });
  };

  // 1. Live subscribe to user friendships and direct chats continuously so friends are immediately ready
  useEffect(() => {
    if (!currentUid || currentUid.startsWith('guest_user_')) return;

    const unsubFriends = subscribeToUserFriendships(currentUid, (friendships) => {
      setRawFriendships(friendships || []);
    });

    const unsubChats = subscribeToUserDirectChats(currentUid, (chats) => {
      setRawDirectChats(chats || []);
    });

    return () => {
      unsubFriends();
      unsubChats();
    };
  }, [currentUid]);

  // 2. Fetch registered app users when modal opens or on component mount
  useEffect(() => {
    if (!currentUid) return;
    setLoadingMembers(true);
    searchUsersInFirestore('', currentUid)
      .then((users) => {
        setAppUsersList(users || []);
        setLoadingMembers(false);
      })
      .catch((e) => {
        console.warn('Error loading app users for group creation:', e);
        setLoadingMembers(false);
      });
  }, [showCreateModal, currentUid]);

  // 3. Reactively combine accepted friendships, direct chats, and appUsers into friendsList
  useEffect(() => {
    const friendMap = new Map<string, {
      uid: string;
      displayName: string;
      photoURL?: string;
      email?: string;
      sjTutorId?: string;
      registrationNumber?: string;
      institution?: string;
    }>();

    // A. Parse accepted friendships from Firestore
    rawFriendships.forEach((f) => {
      if (f.status === 'accepted') {
        const friendUid = f.users?.find((u) => u !== currentUid && (!userUid || u !== userUid));
        if (friendUid) {
          // Check userDetails (canonical schema in firebaseUtils & types), userProfiles (fallback), participantDetails (fallback)
          const detail = f.userDetails?.[friendUid] || (f as any).userProfiles?.[friendUid] || (f as any).participantDetails?.[friendUid];
          friendMap.set(friendUid, {
            uid: friendUid,
            displayName: detail?.displayName || 'Scholar Friend',
            photoURL: detail?.photoURL || '',
            email: detail?.email || '',
            sjTutorId: (detail as any)?.sjTutorId || detail?.registrationNumber || '',
            registrationNumber: detail?.registrationNumber || '',
            institution: detail?.institution || '',
          });
        }
      }
    });

    // B. Enrich with direct chats data if available
    rawDirectChats.forEach((chat) => {
      const otherUid = chat.participants?.find((p: string) => p !== currentUid && (!userUid || p !== userUid));
      if (otherUid) {
        const detail = chat.participantDetails?.[otherUid];
        if (friendMap.has(otherUid)) {
          const existing = friendMap.get(otherUid)!;
          if (detail?.displayName && (!existing.displayName || existing.displayName === 'Scholar Friend' || existing.displayName === 'Student')) {
            existing.displayName = detail.displayName;
          }
          if (detail?.photoURL && !existing.photoURL) {
            existing.photoURL = detail.photoURL;
          }
        }
      }
    });

    // C. Cross-reference with appUsersList for latest live displayName, photoURL, ID registration number, and institution
    appUsersList.forEach((user) => {
      if (friendMap.has(user.uid)) {
        const existing = friendMap.get(user.uid)!;
        if (user.displayName && (!existing.displayName || existing.displayName === 'Scholar Friend' || existing.displayName === 'Student')) {
          existing.displayName = user.displayName;
        }
        if (user.photoURL && !existing.photoURL) {
          existing.photoURL = user.photoURL;
        }
        if (user.email && !existing.email) {
          existing.email = user.email;
        }
        if (user.sjTutorId && !existing.sjTutorId) {
          existing.sjTutorId = user.sjTutorId;
        }
        if (user.registrationNumber && !existing.registrationNumber) {
          existing.registrationNumber = user.registrationNumber;
        }
        if (user.institution && !existing.institution) {
          existing.institution = user.institution;
        }
      }
    });

    setFriendsList(Array.from(friendMap.values()));
  }, [rawFriendships, rawDirectChats, appUsersList, currentUid, userUid]);

  // Edit Group Modal States
  const [showEditModal, setShowEditModal] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupSubject, setEditGroupSubject] = useState('');
  const [editGroupDescription, setEditGroupDescription] = useState('');
  const [editGroupIsPublic, setEditGroupIsPublic] = useState(true);
  const [editGroupIconType, setEditGroupIconType] = useState<'emoji' | 'url' | 'file'>('emoji');
  const [editGroupIconEmoji, setEditGroupIconEmoji] = useState('📚');
  const [editGroupIconUrl, setEditGroupIconUrl] = useState('');
  const [editOnlyAdminsCanPost, setEditOnlyAdminsCanPost] = useState(false);
  const [editOnlyAdminsCanEditInfo, setEditOnlyAdminsCanEditInfo] = useState(false);


  // Request to Join Public Group
  const handleRequestToJoinGroup = async (group: StudyGroup) => {
    const userReq = {
      uid: currentUid,
      displayName: currentName,
      photoURL: userProfile.photoURL || ''
    };

    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const currentReqs = g.joinRequests || {};
        return {
          ...g,
          joinRequests: {
            ...currentReqs,
            [currentUid]: {
              uid: currentUid,
              displayName: currentName,
              photoURL: userProfile.photoURL || '',
              requestedAt: Date.now()
            }
          }
        };
      })
    );

    const sentOk = await requestJoinGroupInFirestore(group.id, userReq);
    if (!sentOk) {
      setGroups((prev) =>
        prev.map((g) => {
          if (g.id !== group.id) return g;
          const reverted = { ...(g.joinRequests || {}) };
          delete reverted[currentUid];
          return { ...g, joinRequests: reverted };
        })
      );
      triggerToast('Request Failed', `Could not send join request to "${group.name}". Please try again.`, 'Important Alerts');
      return;
    }

    triggerToast('Join Request Sent! 📩', `Your request to join "${group.name}" was sent to the owner.`, 'Important Alerts');

    if (group.createdBy) {
      await sendNotification(
        'New Join Request 📩',
        `${currentName} requested to join your group "${group.name}".`,
        'Important Alerts',
        group.createdBy,
        undefined,
        {
          type: 'group_join_request',
          groupId: group.id,
          requesterUid: currentUid,
          requesterName: currentName
        }
      );
    }
  };

  // Group Owner/Admin: Approve Join Request
  const handleApproveJoinRequest = async (groupId: string, req: { uid: string; displayName: string; photoURL?: string }) => {
    const newMember: GroupMember = {
      uid: req.uid,
      displayName: req.displayName || 'Student',
      photoURL: req.photoURL || '',
      role: 'member',
      joinedAt: Date.now()
    };

    const previousGroups = groups;
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const updatedMembers = { ...(g.members || {}), [req.uid]: newMember };
        const updatedReqs = { ...(g.joinRequests || {}) };
        delete updatedReqs[req.uid];
        return {
          ...g,
          members: updatedMembers,
          memberCount: Object.keys(updatedMembers).length,
          joinRequests: updatedReqs
        };
      })
    );

    const approvedOk = await handleJoinRequestInFirestore(groupId, req.uid, true, newMember);
    if (!approvedOk) {
      setGroups(previousGroups);
      triggerToast('Approval Failed', `Could not approve ${req.displayName}. Please check your connection and try again.`, 'Important Alerts');
      return;
    }

    triggerToast('Member Approved! 🎉', `${req.displayName} is now a member of the group.`, 'Important Alerts');

    const approvedGroupName = groups.find((g) => g.id === groupId)?.name || activeGroup?.name || 'Study Group';
    await sendNotification(
      'Join Request Approved! 🎉',
      `Your request to join "${approvedGroupName}" was approved by the owner!`,
      'Important Alerts',
      req.uid
    ).catch(() => {});
  };

  // Group Owner/Admin: Decline Join Request
  const handleDeclineJoinRequest = async (groupId: string, reqUid: string) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const updatedReqs = { ...(g.joinRequests || {}) };
        delete updatedReqs[reqUid];
        return {
          ...g,
          joinRequests: updatedReqs
        };
      })
    );

    triggerToast('Request Declined', 'Join request was removed.', 'Important Alerts');
    await handleJoinRequestInFirestore(groupId, reqUid, false);
  };

  // Open Edit Group Settings Modal
  const handleOpenEditModal = () => {
    if (!activeGroup) return;
    setEditGroupName(activeGroup.name || '');
    setEditGroupSubject(activeGroup.subject || '');
    setEditGroupDescription(activeGroup.description || '');
    setEditGroupIsPublic(activeGroup.isPublic !== false);
    setEditGroupIconEmoji(activeGroup.iconEmoji || '📚');
    setEditGroupIconUrl(activeGroup.iconUrl || '');
    setEditGroupIconType(activeGroup.iconUrl ? 'url' : 'emoji');
    setEditOnlyAdminsCanPost(Boolean(activeGroup.onlyAdminsCanPost));
    setEditOnlyAdminsCanEditInfo(Boolean(activeGroup.onlyAdminsCanEditInfo));
    setShowEditModal(true);
  };

  // Save Group Settings (Privacy, Icon, Info, Permissions)
  const handleSaveGroupSettings = async () => {
    if (!activeGroup || !editGroupName.trim() || !editGroupSubject.trim()) {
      alert('Please fill in group name and subject.');
      return;
    }

    const finalIconUrl = editGroupIconType !== 'emoji' && editGroupIconUrl.trim() ? editGroupIconUrl.trim() : '';

    const updates: Partial<StudyGroup> = {
      name: editGroupName.trim(),
      subject: editGroupSubject.trim(),
      description: editGroupDescription.trim(),
      isPublic: editGroupIsPublic,
      iconEmoji: editGroupIconEmoji,
      iconUrl: finalIconUrl,
      onlyAdminsCanPost: editOnlyAdminsCanPost,
      onlyAdminsCanEditInfo: editOnlyAdminsCanEditInfo
    };

    setGroups((prev) =>
      prev.map((g) => (g.id === activeGroup.id ? { ...g, ...updates, updatedAt: Date.now() } : g))
    );

    setShowEditModal(false);
    triggerToast('Settings Saved ⚙️', 'Group privacy and admin permissions updated successfully!', 'Important Alerts');

    await updateGroupInFirestore(activeGroup.id, updates);
  };

  // Owner: Promote Member to Admin / Revoke Admin
  const handleToggleMemberRole = async (group: StudyGroup, memberUid: string, currentRole?: string) => {
    const newRole: 'admin' | 'member' = currentRole === 'admin' ? 'member' : 'admin';
    const actionLabel = newRole === 'admin' ? 'Promoted to Admin 🛡️' : 'Demoted to Member';

    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const updatedMembers = { ...g.members };
        if (updatedMembers[memberUid]) {
          updatedMembers[memberUid] = { ...updatedMembers[memberUid], role: newRole };
        }
        return { ...g, members: updatedMembers };
      })
    );

    triggerToast(actionLabel, `Member status updated to ${newRole}.`, 'Important Alerts');
    await updateGroupMemberRoleInFirestore(group.id, memberUid, newRole);
  };

  const handleToggleMemberMessaging = async (group: StudyGroup, memberUid: string, canMessage: boolean) => {
    const newStatus = !canMessage;
    
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const updatedMembers = { ...g.members };
        if (updatedMembers[memberUid]) {
          updatedMembers[memberUid] = { ...updatedMembers[memberUid], canMessage: newStatus };
        }
        return { ...g, members: updatedMembers };
      })
    );

    triggerToast('Permission Updated', newStatus ? 'Member can now send messages.' : 'Member muted.', 'Important Alerts');
    await updateGroupMemberMessagingInFirestore(group.id, memberUid, newStatus);
  };

  const handleSaveGroupBgSettings = (settings: ChatBgSettings) => {
    if (!activeGroupId) return;
    setPersonalGroupBgs((prev) => {
      const updated = { ...prev, [activeGroupId]: settings };
      try {
        const storageKey = `sjtutor_personal_group_bg_${currentUid}`;
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch (err) {
        console.error("Failed to save personal group wallpaper", err);
      }
      return updated;
    });
    triggerToast('Personal Wallpaper Saved! 🎨', 'Applied personal wallpaper to your screen for this group chat.', 'Important Alerts');
  };

  const handleClearGroupBgSettings = () => {
    if (!activeGroupId) return;
    setPersonalGroupBgs((prev) => {
      const updated = { ...prev };
      delete updated[activeGroupId];
      try {
        const storageKey = `sjtutor_personal_group_bg_${currentUid}`;
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch (err) {
        console.error("Failed to clear personal group wallpaper", err);
      }
      return updated;
    });
    triggerToast('Wallpaper Reset', 'Reset to default theme for your view.', 'Important Alerts');
  };

  // Delete message for everyone in group (Owner / Admin / Message Author)
  const handleDeleteMessageForEveryone = async (messageId: string) => {
    if (!activeGroupId) return;

    setMessages((prev) => prev.filter((m) => m.id !== messageId));

    const success = await deleteGroupMessageInFirestore(activeGroupId, messageId);
    if (success) {
      triggerToast('Message Deleted 🗑️', 'Message removed for everyone in group.', 'Important Alerts');
    } else {
      triggerToast('Delete Error', 'Failed to delete message from group server.', 'Important Alerts');
    }
  };

  const handleInviteUser = async () => {
    const queryTerm = inviteRegId.trim();
    if (!queryTerm || !activeGroup) return;
    setInviting(true);
    try {
      const normalizedQuery = queryTerm.toLowerCase();
      const matches = await searchUsersInFirestore(queryTerm, currentUid);

      // Prefer exact match on email, sjTutorId, or registrationNumber before partial name match
      const targetUser =
        matches.find(
          (u) =>
            (u.email || '').toLowerCase() === normalizedQuery ||
            (u.sjTutorId || '').toLowerCase() === normalizedQuery ||
            (u.registrationNumber || '').toLowerCase() === normalizedQuery
        ) || matches[0];

      if (!targetUser) {
        triggerToast(
          'Student Not Registered Yet',
          queryTerm.includes('@')
            ? `No account found for ${queryTerm}. Ask them to sign in to SJ Tutor AI once first.`
            : 'No student found with that Gmail, SJ Tutor ID, Registration ID, or name.',
          'Important Alerts'
        );
      } else {
        const targetUserId = targetUser.uid;
        if (activeGroup.members?.[targetUserId]) {
          triggerToast('Already a Member', `${targetUser.displayName} is already in this group.`, 'Important Alerts');
        } else {
          const isAcceptedFriend = friendsList.some((f) => f.uid === targetUserId);
          const invitedOk = await inviteUserToGroupInFirestore(
            activeGroup.id,
            {
              uid: targetUserId,
              displayName: targetUser.displayName || 'Student',
              photoURL: targetUser.photoURL || '',
            },
            currentUid,
            isAcceptedFriend
          );

          if (!invitedOk) {
            triggerToast('Invite Failed', 'Could not save invitation to group. Please try again.', 'Important Alerts');
            return;
          }

          await sendNotification(
            isAcceptedFriend ? 'Added to Study Group 🎉' : 'Group Invitation 📩',
            isAcceptedFriend
              ? `${userProfile.displayName || 'A friend'} added you to "${activeGroup.name}".`
              : `${userProfile.displayName || 'A student'} invited you to join "${activeGroup.name}".`,
            'Important Alerts',
            targetUserId,
            undefined,
            {
              type: 'group_invite',
              groupId: activeGroup.id,
              inviterName: userProfile.displayName || 'A user',
              groupName: activeGroup.name
            }
          ).catch(() => {});

          triggerToast(
            isAcceptedFriend ? 'Friend Added! 🎉' : 'Invite Sent! 📩',
            isAcceptedFriend
              ? `${targetUser.displayName} was added directly to "${activeGroup.name}".`
              : `Invitation sent to ${targetUser.displayName} (${targetUser.email || targetUser.sjTutorId || 'Student'}).`,
            'Important Alerts'
          );
          setInviteRegId('');
        }
      }
    } catch (err) {
      console.error('Invite failed', err);
      triggerToast('Invite Failed', 'Could not send invite. Please try again.', 'Important Alerts');
    } finally {
      setInviting(false);
    }
  };

  const handleCreateGroupSubmit = async () => {
    if (isCreatingGroup) return;
    if (!newGroupName.trim() || !newGroupSubject.trim()) {
      triggerToast('Missing Details', 'Please enter both a squad name and a subject.', 'Important Alerts', true);
      return;
    }

    setIsCreatingGroup(true);
    try {
      const now = Date.now();
      const baseSlug = formatGroupSlug(newGroupName.trim());
      const existingSame = groups.some((g) => g.id === baseSlug || g.slug === baseSlug);
      const groupId = existingSame ? `${baseSlug}_${now.toString(36).slice(-4)}` : baseSlug;
      const finalIconUrl = newGroupIconType !== 'emoji' && newGroupIconUrl.trim() ? newGroupIconUrl.trim() : undefined;

      // Separate selected members: Friends (direct join, no permission required) vs Other App Scholars (invited)
      const selectedList = Object.values(selectedGroupMembers);
      const directFriends = selectedList.filter((m) => m.isFriend);
      const invitedScholars = selectedList.filter((m) => !m.isFriend);

      // Initial members: Creator + Friends
      const initialMembers: Record<string, GroupMember> = {
        [currentUid]: {
          uid: currentUid,
          displayName: currentName,
          role: 'admin',
          photoURL: userProfile.photoURL,
          joinedAt: now,
          lastActive: now,
        },
      };

      directFriends.forEach((f) => {
        initialMembers[f.uid] = {
          uid: f.uid,
          displayName: f.displayName,
          photoURL: f.photoURL,
          role: 'member',
          joinedAt: now,
        };
      });

      // Initial invited members: Non-friend app scholars
      const initialInvited: Record<string, { uid: string; displayName: string; photoURL?: string; invitedAt: number; invitedBy: string; isFriend?: boolean }> = {};
      invitedScholars.forEach((s) => {
        initialInvited[s.uid] = {
          uid: s.uid,
          displayName: s.displayName,
          photoURL: s.photoURL,
          invitedAt: now,
          invitedBy: currentUid,
          isFriend: false,
        };
      });

      const newGroup: StudyGroup = {
        id: groupId,
        slug: groupId,
        name: newGroupName.trim(),
        description: newGroupDescription.trim() || `Official study group for ${newGroupSubject.trim()}`,
        subject: newGroupSubject.trim(),
        gradeClass: userProfile.grade || 'General',
        iconEmoji: newGroupEmoji,
        iconUrl: finalIconUrl,
        bgColor: newGroupColor,
        createdBy: currentUid,
        creatorName: currentName,
        createdAt: now,
        updatedAt: now,
        members: initialMembers,
        invitedMembers: initialInvited,
        memberCount: Object.keys(initialMembers).length,
        isPublic: newGroupIsPublic,
        inviteCode: 'JOIN' + Math.random().toString(36).substring(2, 6).toUpperCase(),
        lastMessage: { text: 'Squad created! Welcome members!', senderName: currentName, timestamp: now },
      };

      // Pin the newly created group locally so any racing onSnapshot never clears or replaces it
      recentlyCreatedGroupRef.current = { group: newGroup, expiresAt: now + 20000 };
      setGroups((prev) => [newGroup, ...prev.filter((g) => g.id !== groupId)]);

      const createdOk = await createGroupInFirestore(newGroup);
      if (!createdOk) {
        recentlyCreatedGroupRef.current = null;
        setGroups((prev) => prev.filter((g) => g.id !== groupId));
        triggerToast(
          'Could Not Create Squad',
          'Please check your connection and try creating the squad again.',
          'Important Alerts',
          true
        );
        return;
      }

      // Immediately close modal & reset form fields
      setNewGroupName('');
      setNewGroupSubject('');
      setNewGroupDescription('');
      setNewGroupIconUrl('');
      setNewGroupIconType('emoji');
      setSelectedGroupMembers({});
      setMemberPickerSearch('');
      setShowCreateModal(false);

      // Seed welcome message inside the newly created squad chat (non-blocking)
      const welcomeMsg: GroupMessage = {
        id: `msg_welcome_${now}`,
        groupId,
        senderId: currentUid,
        senderName: currentName,
        senderAvatar: userProfile.photoURL,
        text: `🚀 Created "${newGroup.name}" (${newGroup.subject})! Welcome to the squad.`,
        timestamp: now,
        type: 'text',
      };
      safeLocalStorageSet(`group_msgs_${groupId}`, JSON.stringify([welcomeMsg]));
      setMessages([welcomeMsg]);
      sendGroupMessageInFirestore(groupId, welcomeMsg).catch((e) =>
        console.warn('Welcome message save notice:', e)
      );

      // Automatically redirect into the newly created group (both desktop & mobile/tablet)
      setGroupsMainTab('groups');
      setActiveTab('my');
      setSearchQuery('');
      setShowGroupInfo(false);
      setActiveGroupId(groupId);
      setShowMobileChat(true);
      safeLocalStorageSet('sjtutor_active_group_id', groupId);
      syncBrowserUrl(AppMode.GROUPS, {
        groupSlug: newGroup.slug || groupId,
        customTitle: `${newGroup.name} - Study Group | SJ Tutor AI`,
      });
      onActiveGroupChange?.(newGroup);

      // Build confirmation summary & fire instant toast + persisted creator notification
      const membersAddedCount = directFriends.length;
      const membersInvitedCount = invitedScholars.length;
      let toastSummary = `Your ${newGroupIsPublic ? 'public' : 'private'} squad "${newGroup.name}" is live and ready!`;
      if (membersAddedCount > 0 || membersInvitedCount > 0) {
        toastSummary += ` Added ${membersAddedCount} friend${membersAddedCount === 1 ? '' : 's'} & invited ${membersInvitedCount} scholar${membersInvitedCount === 1 ? '' : 's'}.`;
      }

      triggerToast('Squad Created! 🚀', toastSummary, 'Important Alerts', true);

      // Persist creator notification to Notification Center (deduped in triggerToast so it won't double-pop)
      sendNotification(
        'Squad Created! 🚀',
        toastSummary,
        'Important Alerts',
        currentUid,
        undefined,
        {
          type: 'group_created',
          groupId: newGroup.id,
          groupName: newGroup.name,
        }
      ).catch((e) => console.warn('Creator notif error:', e));

      // Send notifications to friends added directly (non-blocking)
      directFriends.forEach((f) => {
        sendNotification(
          'Added to Study Group 🎉',
          `${currentName} added you directly to the study group "${newGroup.name}". You have full access to chat and study rooms.`,
          'Important Alerts',
          f.uid,
          undefined,
          {
            type: 'group_added',
            groupId: newGroup.id,
            groupName: newGroup.name,
            addedBy: currentName,
          }
        ).catch((e) => console.warn('Direct friend notif error:', e));
      });

      // Send notifications to invited scholars (non-blocking)
      invitedScholars.forEach((inv) => {
        sendNotification(
          'Study Group Invitation 📨',
          `${currentName} invited you to join "${newGroup.name}". You can Accept or Decline in My Groups.`,
          'Important Alerts',
          inv.uid,
          undefined,
          {
            type: 'group_invite',
            groupId: newGroup.id,
            groupName: newGroup.name,
            inviterName: currentName,
          }
        ).catch((e) => console.warn('Invited scholar in-app notif error:', e));

        try {
          NotificationService.showLocalNotification(
            'Study Group Invitation 📨',
            `${currentName} invited you to join "${newGroup.name}" on SJ Tutor AI.`,
            'Important Alerts'
          );
        } catch (err) {
          console.warn('Outside-app notification error:', err);
        }
      });
    } catch (err) {
      console.error('Create squad failed:', err);
      triggerToast(
        'Could Not Create Squad',
        'Something went wrong while creating your squad. Please try again.',
        'Important Alerts',
        true
      );
    } finally {
      setIsCreatingGroup(false);
    }
  };

  // Accept Group Invitation
  const handleAcceptInvitation = async (group: StudyGroup) => {
    const newMember: GroupMember = {
      uid: currentUid,
      displayName: currentName,
      photoURL: userProfile.photoURL,
      role: 'member',
      joinedAt: Date.now()
    };

    // 1. Update in Firestore
    await acceptGroupInvitationInFirestore(group.id, newMember);

    // 2. Post welcome message to group
    const welcomeMsg: GroupMessage = {
      id: 'msg_sys_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      groupId: group.id,
      senderId: 'system',
      senderName: 'System',
      text: `🎉 ${currentName} accepted the invitation and joined the group!`,
      timestamp: Date.now(),
      type: 'text',
      status: 'delivered'
    };
    await sendGroupMessageInFirestore(group.id, welcomeMsg);

    // 3. Update local state
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const updatedInvited = { ...(g.invitedMembers || {}) };
        delete updatedInvited[currentUid];
        if (userUid) delete updatedInvited[userUid];

        const updatedMembers = {
          ...(g.members || {}),
          [currentUid]: newMember
        };

        return {
          ...g,
          invitedMembers: updatedInvited,
          members: updatedMembers,
          memberCount: Object.keys(updatedMembers).length,
          lastMessage: { text: welcomeMsg.text, senderName: 'System', timestamp: Date.now() }
        };
      })
    );

    setActiveGroupId(group.id);
    setActiveTab('my');
    setShowMobileChat(true);

    // 4. Notify group creator
    if (group.createdBy) {
      await sendNotification(
        'Invitation Accepted! 🎉',
        `${currentName} accepted the invitation and joined your group "${group.name}".`,
        'Important Alerts',
        group.createdBy
      ).catch((e) => console.warn('Accept notif error:', e));
    }

    triggerToast('Joined Group! 🎉', `You have accepted the invitation and joined "${group.name}".`, 'Important Alerts');
  };

  // Decline Group Invitation
  const handleDeclineInvitation = async (group: StudyGroup) => {
    // 1. Update in Firestore
    await declineGroupInvitationInFirestore(group.id, currentUid);
    if (userUid && userUid !== currentUid) {
      await declineGroupInvitationInFirestore(group.id, userUid);
    }

    // 2. Send small message to the group
    const declineMsg: GroupMessage = {
      id: 'msg_sys_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      groupId: group.id,
      senderId: 'system',
      senderName: 'System',
      text: `👋 ${currentName} declined the invitation to join this group.`,
      timestamp: Date.now(),
      type: 'text',
      status: 'delivered'
    };
    await sendGroupMessageInFirestore(group.id, declineMsg);

    // 3. Remove group from user's "My Groups"
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== group.id) return g;
        const updatedInvited = { ...(g.invitedMembers || {}) };
        delete updatedInvited[currentUid];
        if (userUid) delete updatedInvited[userUid];
        return {
          ...g,
          invitedMembers: updatedInvited,
          lastMessage: { text: declineMsg.text, senderName: 'System', timestamp: Date.now() }
        };
      })
    );

    // If active group was the declined group, switch active
    if (activeGroupId === group.id) {
      const remainingJoined = groups.filter((g) => g.id !== group.id && (isMemberOf(g) || isInvitedTo(g)));
      setActiveGroupId(remainingJoined.length > 0 ? remainingJoined[0].id : '');
      setShowMobileChat(false);
    }

    // 4. Notify creator
    if (group.createdBy) {
      await sendNotification(
        'Invitation Declined',
        `${currentName} declined the invitation to join "${group.name}".`,
        'Important Alerts',
        group.createdBy
      ).catch((e) => console.warn('Decline notif error:', e));
    }

    triggerToast('Invitation Declined', `"${group.name}" was removed from your My Groups list.`, 'Important Alerts');
  };

  // Filter groups
  const filteredGroups = groups.filter((g) => {
    const isMember = isMemberOf(g);
    const isInvited = isInvitedTo(g);
    const matchesTab = activeTab === 'my' ? (isMember || isInvited) : (!isMember && !isInvited && g.isPublic);
    const matchesSearch =
      (g.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (g.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (g.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const incomingFriendRequestsCount = useMemo(
    () =>
      rawFriendships.filter(
        (f) => f.status === 'pending' && f.requestedBy !== currentUid && (!userUid || f.requestedBy !== userUid)
      ).length,
    [rawFriendships, currentUid, userUid]
  );

  const totalPendingGroupJoinRequests = useMemo(() => {
    return groups.reduce((acc, g) => {
      const canManage =
        g.createdBy === currentUid ||
        (userUid && g.createdBy === userUid) ||
        g.members?.[currentUid]?.role === 'admin' ||
        (userUid && g.members?.[userUid]?.role === 'admin');
      if (!canManage || !g.joinRequests) return acc;
      return acc + Object.keys(g.joinRequests).length;
    }, 0);
  }, [groups, currentUid, userUid]);

  if (groupsMainTab === 'direct_chat') {
    return (
      <div className="w-full h-full min-h-0 flex-1 flex flex-col space-y-3 max-w-7xl mx-auto">
        {/* Main Header Toggle */}
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm max-w-xs sm:max-w-md shrink-0">
          <button
            onClick={() => setGroupsMainTab('groups')}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-3 sm:px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all"
          >
            <Users className="w-4 h-4" />
            <span>Study Groups</span>
            {totalPendingGroupJoinRequests > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-500 text-white rounded-full">
                {totalPendingGroupJoinRequests}
              </span>
            )}
          </button>
          <button
            onClick={() => setGroupsMainTab('direct_chat')}
            className="flex-1 flex items-center justify-center gap-2 py-2 px-3 sm:px-4 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 shadow-md transition-all"
          >
            <MessageSquare className="w-4 h-4" />
            <span>1-on-1 Friend Chat</span>
            {incomingFriendRequestsCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-slate-950 text-amber-400 rounded-full">
                {incomingFriendRequestsCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 min-h-0 w-full flex flex-col">
          <DirectChatView
            user={directChatUser}
            userProfile={userProfile}
            onOpenAuthModal={onOpenAuthModal || (() => {})}
            initialTargetUser={targetDirectUser}
            onStartDirectCall={onStartDirectCall}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-0 flex-1 flex flex-col space-y-3 max-w-7xl mx-auto">
      {/* Main Mode Toggle Header */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm max-w-xs sm:max-w-md shrink-0">
        <button
          onClick={() => setGroupsMainTab('groups')}
          className="flex-1 flex items-center justify-center gap-2 py-2 px-3 sm:px-4 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-md transition-all"
        >
          <Users className="w-4 h-4" />
          <span>Study Groups</span>
          {totalPendingGroupJoinRequests > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-500 text-white rounded-full">
              {totalPendingGroupJoinRequests}
            </span>
          )}
        </button>
        <button
          onClick={() => setGroupsMainTab('direct_chat')}
          className="flex-1 flex items-center justify-center gap-2 py-2 px-3 sm:px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all"
        >
          <MessageSquare className="w-4 h-4" />
          <span>1-on-1 Friend Chat</span>
          {incomingFriendRequestsCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-500 text-white rounded-full animate-pulse">
              {incomingFriendRequestsCount}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 min-h-0 w-full bg-white dark:bg-slate-900 shadow-xl flex overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 transition-all duration-300">
      {/* LEFT SIDEBAR: GROUP LIST */}
      <div
        className={`${
          showMobileChat ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-80 xl:w-96 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex-shrink-0 min-h-0 h-full`}
      >
        {/* Sidebar Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md shrink-0">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                  Study Groups
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setShowQRScannerModal(true)}
                className="p-2 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 rounded-xl transition-all active:scale-95 flex items-center justify-center text-xs font-bold shrink-0 shadow-xs"
                title="Scan or Upload Group QR Code"
              >
                <ScanLine className="w-4 h-4" />
              </button>

              <button
                onClick={() => setShowJoinByIdModal(true)}
                className="p-2 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/60 rounded-xl transition-all active:scale-95 flex items-center justify-center text-xs font-bold shrink-0"
                title="Join Group by ID, Invite Code, or Link"
              >
                <LinkIcon className="w-4 h-4" />
              </button>

              <button
                onClick={() => setShowCreateModal(true)}
                className="p-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center shrink-0"
                title="Create New Study Group"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search groups or subjects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/30 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex p-1 bg-slate-200/60 dark:bg-slate-800 rounded-xl text-xs font-bold">
            <button
              onClick={() => setActiveTab('my')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${
                activeTab === 'my'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              My Groups ({groups.filter((g) => isMemberOf(g) || isInvitedTo(g)).length})
            </button>
            <button
              onClick={() => setActiveTab('explore')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${
                activeTab === 'explore'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Explore Hubs
            </button>
          </div>

          {/* Quick Review Bar when any admin group has pending join requests */}
          {totalPendingGroupJoinRequests > 0 && (
            <button
              type="button"
              onClick={() => {
                const groupWithReq = groups.find((g) => {
                  const canManage =
                    g.createdBy === currentUid ||
                    (userUid && g.createdBy === userUid) ||
                    g.members?.[currentUid]?.role === 'admin' ||
                    (userUid && g.members?.[userUid]?.role === 'admin');
                  return canManage && g.joinRequests && Object.keys(g.joinRequests).length > 0;
                });
                if (groupWithReq) {
                  setActiveTab('my');
                  handleSelectGroup(groupWithReq);
                  setShowRequestsModal(true);
                }
              }}
              className="mt-2.5 w-full px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2 text-xs font-bold transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">
                  {totalPendingGroupJoinRequests} Pending Join Request{totalPendingGroupJoinRequests === 1 ? '' : 's'}
                </span>
              </span>
              <span className="px-2 py-0.5 bg-rose-500 text-white rounded-lg text-[10px] font-extrabold shrink-0">
                Review
              </span>
            </button>
          )}
        </div>

        {/* Group Items List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
          {filteredGroups.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-400">
                <Users className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
                {activeTab === 'my' ? 'No Joined Groups Yet' : 'No Public Groups Found'}
              </p>
              <p className="text-xs text-slate-400 mb-4 max-w-xs mx-auto">
                {activeTab === 'my'
                  ? 'Join an existing study hub, accept an invite, or create your own study group!'
                  : 'Try adjusting your search query or create a new group.'}
              </p>
              <button
                onClick={() => {
                  if (activeTab === 'my') setActiveTab('explore');
                  else setShowCreateModal(true);
                }}
                className="px-4 py-2 bg-primary-600 text-white rounded-xl text-xs font-bold hover:bg-primary-700 transition"
              >
                {activeTab === 'my' ? 'Explore Public Groups' : 'Create Group'}
              </button>
            </div>
          ) : (
            filteredGroups.map((group, groupIdx) => {
              const isActive = group.id === activeGroupId;
              const isMember = isMemberOf(group);
              const isInvited = isInvitedTo(group);

              return (
                <div
                  key={group.id || `group-item-${groupIdx}-${group.name}`}
                  onClick={() => handleSelectGroup(group)}
                  className={`p-3.5 rounded-2xl cursor-pointer transition-all border ${
                    isActive
                      ? 'bg-primary-50 dark:bg-slate-800 border-primary-300/50 dark:border-slate-700 shadow-sm'
                      : 'bg-white dark:bg-slate-800/60 border-slate-100 dark:border-slate-800/80 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Group Avatar / Icon */}
                    <div className="relative shrink-0">
                      {renderGroupIcon(group, "w-12 h-12 text-xl")}
                      {isMember ? (
                        <div className="absolute -bottom-1 -right-1 w-4.5 h-4.5 bg-emerald-500 border-2 border-white dark:border-slate-800 rounded-full flex items-center justify-center shadow-sm">
                          <Check className="w-2.5 h-2.5 text-white" />
                        </div>
                      ) : isInvited ? (
                        <div className="absolute -bottom-1 -right-1 w-4.5 h-4.5 bg-amber-500 border-2 border-white dark:border-slate-800 rounded-full flex items-center justify-center shadow-sm text-white" title="Invited">
                          <Mail className="w-2.5 h-2.5" />
                        </div>
                      ) : null}
                    </div>

                    {/* Info Snippet */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm truncate">
                          {group.name}
                        </h3>
                        {group.lastMessage?.timestamp && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {new Date(group.lastMessage.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold rounded-md truncate">
                          {group.subject}
                        </span>
                        {group.isPublic ? (
                          <span className="px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-md flex items-center gap-0.5">
                            <Globe className="w-2.5 h-2.5" /> Public
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 text-[10px] font-bold rounded-md flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> Private
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          • {group.memberCount} members
                        </span>
                        {(group.createdBy === currentUid ||
                          (userUid && group.createdBy === userUid) ||
                          group.members?.[currentUid]?.role === 'admin' ||
                          (userUid && group.members?.[userUid]?.role === 'admin')) &&
                          group.joinRequests &&
                          Object.keys(group.joinRequests).length > 0 && (
                            <span className="px-1.5 py-0.5 bg-rose-500 text-white text-[10px] font-extrabold rounded-md animate-pulse">
                              {Object.keys(group.joinRequests).length} req
                            </span>
                          )}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {group.lastMessage ? (
                          <span>
                            <strong className="text-slate-700 dark:text-slate-300">
                              {group.lastMessage.senderName}:{' '}
                            </strong>
                            {group.lastMessage.text}
                          </span>
                        ) : (
                          group.description
                        )}
                      </p>
                    </div>

                    {!isMember && !isInvited && activeTab === 'explore' && (
                      group.joinRequests?.[currentUid] ? (
                        <span className="px-2.5 py-1.5 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" /> Requested
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRequestToJoinGroup(group);
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex-shrink-0 shadow-sm active:scale-95"
                        >
                          Ask to Join
                        </button>
                      )
                    )}
                  </div>

                  {/* Quick Accept/Decline for invited groups in My Groups */}
                  {isInvited && !isMember && (
                    <div
                      className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded-md text-[10px] font-bold flex items-center gap-1">
                        <Mail className="w-3 h-3" /> Invitation
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleAcceptInvitation(group)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center gap-1 cursor-pointer active:scale-95"
                          title="Accept Invitation"
                        >
                          <Check className="w-3 h-3" /> Accept
                        </button>
                        <button
                          onClick={() => handleDeclineInvitation(group)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-bold transition cursor-pointer active:scale-95 flex items-center gap-1"
                          title="Decline Invitation"
                        >
                          <X className="w-3 h-3" /> Decline
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT SIDEBAR / MAIN CHAT AREA */}
      <div
        className={`${
          !showMobileChat ? 'hidden lg:flex' : 'flex'
        } flex-1 flex-col ${currentGroupBg?.imageUrl || currentGroupBg?.bgColor ? '' : 'bg-slate-100/60 dark:bg-slate-950'} relative overflow-hidden ${
          isEnlarged ? 'fixed inset-0 z-[100] h-screen w-screen bg-white dark:bg-slate-950 flex' : ''
        }`}
        style={{
          background: currentGroupBg?.bgColor || undefined,
        }}
      >
        {/* Background Image Layer with Blur (Personal Wallpaper) */}
        {currentGroupBg?.imageUrl && (
          <div 
            className="absolute inset-0 bg-cover bg-center pointer-events-none z-0 transition-all"
            style={{
              backgroundImage: `url(${currentGroupBg.imageUrl})`,
              filter: (currentGroupBg.blur || 0) > 0 ? `blur(${currentGroupBg.blur}px)` : undefined,
              transform: (currentGroupBg.blur || 0) > 0 ? 'scale(1.05)' : undefined,
            }}
          />
        )}

        {/* Semi-transparent overlay for text readability */}
        {(currentGroupBg?.imageUrl || currentGroupBg?.bgColor) && (
          <div 
            className="absolute inset-0 bg-black pointer-events-none z-0 transition-opacity" 
            style={{ opacity: currentGroupBg.overlayOpacity ?? 0.45 }}
          />
        )}
        
        {activeGroup && isMemberOfActive ? (
          <>
            {/* Top Group Chat Header Bar */}
            <div className="px-4 py-3 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-20 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setShowMobileChat(false)}
                  className="lg:hidden p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Back to Groups"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div
                  onClick={() => setShowGroupInfo(true)}
                  className="flex items-center gap-3 cursor-pointer group min-w-0"
                >
                  {renderGroupIcon(activeGroup, "w-11 h-11 text-xl")}

                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 dark:text-white text-base truncate group-hover:text-primary-600 transition">
                      {activeGroup.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {activeGroup.memberCount} {activeGroup.memberCount === 1 ? 'member' : 'members'}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                        {onlineMembersCount} online
                      </span>
                      <span>•</span>
                      <span>{activeGroup.subject}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Actions Header */}
              <div className="flex items-center gap-1.5">
                {/* Start Group Voice Call */}
                <button
                  onClick={() => handleStartOrJoinGroupCall(activeGroup, "audio")}
                  className="p-2 text-emerald-600 dark:text-emerald-400 bg-emerald-50/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 rounded-xl transition shadow-sm flex items-center gap-1 cursor-pointer"
                  title="Start/Join Group Voice Lounge"
                >
                  <Phone className="w-5 h-5" />
                </button>

                {/* Start Group Video Call */}
                <button
                  onClick={() => handleStartOrJoinGroupCall(activeGroup, "video")}
                  className="p-2 text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 rounded-xl transition shadow-sm flex items-center gap-1 cursor-pointer"
                  title="Start/Join Group HD Video Room"
                >
                  <Video className="w-5 h-5" />
                </button>

                {/* Share Group Link */}
                <button
                  onClick={() => {
                    const slugOrId = activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id;
                    const shareUrl = `${window.location.origin}/groups/${slugOrId}`;
                    navigator.clipboard.writeText(shareUrl);
                    triggerToast('Copied Group Link! 🔗', `Direct group link copied: ${shareUrl}`, 'Important Alerts');
                  }}
                  className="p-2 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-xl transition cursor-pointer"
                  title="Share Group Link"
                >
                  <Share2 className="w-5 h-5" />
                </button>

                {/* Enlarge Messages Toggle */}
                <button
                  onClick={() => setIsEnlarged(!isEnlarged)}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    isEnlarged 
                      ? 'text-amber-600 bg-amber-100 dark:bg-amber-950/40 ring-2 ring-amber-500 font-bold' 
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={isEnlarged ? "Exit Enlarge" : "Enlarge Messages"}
                >
                  {isEnlarged ? <Minimize2 className="w-5 h-5 text-amber-600 dark:text-amber-400" /> : <Maximize2 className="w-5 h-5" />}
                </button>

                {/* Group Info Drawer Button */}
                <button
                  onClick={() => setShowGroupInfo(true)}
                  className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer relative"
                  title="Group Info & Members"
                >
                  <Info className="w-5 h-5" />
                  {isAdmin && activeGroup.joinRequests && Object.keys(activeGroup.joinRequests).length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                      {Object.keys(activeGroup.joinRequests).length}
                    </span>
                  )}
                </button>

                {/* Group Settings Button */}
                <button
                  onClick={() => {
                    if (isAdmin) {
                      handleOpenEditModal();
                    } else {
                      setShowGroupInfo(true);
                    }
                  }}
                  className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer relative"
                  title={isAdmin ? "Group Settings & Privacy" : "Group Info"}
                >
                  <Settings className="w-5 h-5 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition" />
                </button>
              </div>
            </div>

            {/* Live Group Study Call in Progress Banner */}
            {activeGroupCallsMap[activeGroup.id] && (
              <div className="mx-4 mt-3 p-3.5 bg-gradient-to-r from-emerald-500/15 via-teal-500/15 to-indigo-500/15 border border-emerald-500/30 dark:border-emerald-500/20 rounded-2xl flex items-center justify-between z-10 shadow-sm backdrop-blur-md animate-fade-in">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3.5 w-3.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      Live Study Call in Progress
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold">
                        {Object.keys(activeGroupCallsMap[activeGroup.id].participants || {}).length} in room
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Started by {activeGroupCallsMap[activeGroup.id].hostName} • Click Join to collaborate live!
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleStartOrJoinGroupCall(activeGroup, activeGroupCallsMap[activeGroup.id].type)}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Join Call</span>
                </button>
              </div>
            )}

            {/* Admin: Pending Join Requests Banner */}
            {isAdmin && activeGroup.joinRequests && Object.keys(activeGroup.joinRequests).length > 0 && (
              <div className="mx-4 mt-3 p-3.5 bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-amber-500/10 border border-amber-500/30 dark:border-amber-500/20 rounded-2xl flex items-center justify-between z-10 shadow-sm backdrop-blur-md animate-fade-in">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <span>{Object.keys(activeGroup.joinRequests).length} Join Request{Object.keys(activeGroup.joinRequests).length === 1 ? '' : 's'} Awaiting Approval</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold animate-pulse">
                        Action Required
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      Students cannot join or send messages without your approval as group admin.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRequestsModal(true)}
                  className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-bold text-xs rounded-xl shadow-md transition active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 ml-2"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Review & Approve</span>
                </button>
              </div>
            )}

            {/* Pinned Message Banner */}
            {activeGroup.pinnedMessageText && (
              <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/60 dark:border-amber-900/40 flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200 z-10">
                <Pin className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                <p className="truncate flex-1">{activeGroup.pinnedMessageText}</p>
              </div>
            )}

            {/* Messages Scroll View */}
            <div 
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar relative"
            >
              {messages.map((msg, msgIdx) => {
                const isMe = msg.senderId === currentUid;
                const isAi = msg.isAi || msg.senderId === 'ai_tutor';
                const messageKey = msg.id || `msg-${msgIdx}-${msg.timestamp}`;

                return (
                  <div
                    key={messageKey}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
                  >
                    <div
                      className={`flex gap-2.5 max-w-[85%] sm:max-w-[75%] ${
                        isMe ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      {/* Avatar */}
                      {!isMe && (
                        <div className="relative flex-shrink-0 mt-1">
                          <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center">
                            {isAi ? (
                              <Logo className="w-full h-full" iconOnly noBorder />
                            ) : msg.senderAvatar ? (
                              <img src={msg.senderAvatar} alt={msg.senderName || 'Member'} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full bg-primary-100 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-primary-700 dark:text-primary-300">
                                {(msg.senderName?.charAt(0) || 'U').toUpperCase()}
                              </div>
                            )}
                          </div>
                          {!isAi && activeGroup?.members?.[msg.senderId] && isMemberOnline(activeGroup.members[msg.senderId]) && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-800 rounded-full shadow-xs"
                              title="Online now"
                            />
                          )}
                        </div>
                      )}

                      {/* Bubble Container */}
                      <div className="flex flex-col">
                        {/* Sender Name */}
                        {!isMe && (
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 ml-1 flex items-center gap-1.5">
                            {msg.senderName || 'Member'}
                            {isAi && (
                              <span className="px-1.5 py-0.2 bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-[9px] font-extrabold rounded-md shadow-xs">
                                AI TUTOR
                              </span>
                            )}
                          </span>
                        )}

                        {/* Message Box */}
                        <div
                          className={`rounded-2xl shadow-sm transition-all relative ${
                            isEnlarged ? 'p-5 text-base sm:text-lg leading-relaxed' : 'p-3.5 text-sm'
                          } ${
                            isMe
                              ? 'bg-primary-600 text-white rounded-tr-xs'
                              : isAi
                              ? 'bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-slate-800 dark:to-purple-950/40 text-slate-900 dark:text-white border border-purple-200 dark:border-purple-800/50 rounded-tl-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700/80 rounded-tl-xs'
                          }`}
                        >
                          {/* Quoted Reply Preview */}
                          {msg.replyTo && (
                            <div
                              className={`mb-2 p-2 rounded-lg text-xs border-l-2 ${
                                isMe
                                  ? 'bg-primary-700/50 border-white text-primary-100'
                                  : 'bg-slate-100 dark:bg-slate-700/50 border-primary-500 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <p className="font-bold text-[10px] opacity-80">{msg.replyTo.senderName}</p>
                              <p className="truncate">{msg.replyTo.text}</p>
                            </div>
                          )}

                          {/* Message Text Content */}
                          {msg.type === 'text' && (
                            <div className="whitespace-pre-wrap leading-relaxed">
                              {renderMessageWithMentionsAndLinks(msg.text, isMe, activeGroup)}
                            </div>
                          )}

                          {/* Image Attachment */}
                          {msg.type === 'image' && msg.mediaUrl && (
                            <div className="space-y-2">
                              <div
                                onClick={() => setPreviewMediaUrl(msg.mediaUrl || null)}
                                className="cursor-pointer relative group/img max-h-60 rounded-xl overflow-hidden"
                                title="Click to enlarge image"
                              >
                                <img
                                  src={msg.mediaUrl}
                                  alt="SharedAttachment"
                                  className="rounded-xl max-h-60 object-cover w-full border border-black/10 group-hover/img:scale-105 transition-transform"
                                />
                                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                                  <Maximize2 className="w-6 h-6 text-white drop-shadow-md" />
                                </div>
                              </div>
                              {msg.text && (
                                <div className="text-xs whitespace-pre-wrap">
                                  {renderMessageWithMentionsAndLinks(msg.text, isMe, activeGroup)}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Interactive Poll Card */}
                          {msg.type === 'poll' && msg.pollData && (
                            <div className="space-y-3 min-w-[240px]">
                              <p className="font-bold text-sm flex items-center gap-1.5">
                                <BarChart2 className="w-4 h-4 text-primary-500" />
                                {msg.pollData.question}
                              </p>

                              {(() => {
                                const totalVotes = msg.pollData.options.reduce(
                                  (sum, opt) => sum + opt.votes.length,
                                  0
                                );

                                return (
                                  <div className="space-y-2">
                                    {msg.pollData.options.map((option, optIdx) => {
                                      const hasVoted = option.votes.includes(currentUid);
                                      const pct = totalVotes > 0 ? Math.round((option.votes.length / totalVotes) * 100) : 0;

                                      return (
                                        <button
                                          key={option.id || `opt-${optIdx}`}
                                          onClick={() => handleVotePoll(msg.id, option.id)}
                                          className={`w-full p-2.5 rounded-xl border text-left transition-all relative overflow-hidden flex items-center justify-between ${
                                            hasVoted
                                              ? 'border-primary-500 bg-primary-500/10 dark:bg-primary-500/20 font-bold'
                                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-slate-800/50'
                                          }`}
                                        >
                                          {/* Fill progress bar */}
                                          <div
                                            className="absolute top-0 left-0 bottom-0 bg-primary-500/15 dark:bg-primary-500/25 transition-all duration-500"
                                            style={{ width: `${pct}%` }}
                                          ></div>

                                          <span className="relative z-10 text-xs truncate mr-2">
                                            {option.text}
                                          </span>

                                          <div className="relative z-10 flex items-center gap-1.5 flex-shrink-0 text-[11px]">
                                            <span className="opacity-70 font-mono">{pct}%</span>
                                            {hasVoted && <Check className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" />}
                                          </div>
                                        </button>
                                      );
                                    })}
                                    <p className="text-[10px] opacity-70 text-right">
                                      {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                                    </p>
                                  </div>
                                );
                              })()}
                            </div>
                          )}

                          {/* Voice Note Card */}
                          {msg.type === 'voice' && (
                            <div className="p-1 space-y-1.5 min-w-[200px]">
                              {msg.voiceUrl && msg.voiceUrl.startsWith('data:audio') ? (
                                <audio controls src={msg.voiceUrl} className="w-full h-8 rounded-lg outline-none" />
                              ) : (
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-full bg-primary-500 text-white flex items-center justify-center">
                                    <Play className="w-4 h-4 ml-0.5 fill-current" />
                                  </div>
                                  <div className="flex-1">
                                    <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                      <div className="h-full bg-primary-500 w-2/3"></div>
                                    </div>
                                    <span className="text-[10px] opacity-70 mt-1 block">Voice Message</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Footer Timestamp & Status */}
                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] mt-1.5 ${
                              isMe ? 'text-primary-100' : 'text-slate-400'
                            }`}
                          >
                            <span>
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            {isMe && <CheckCheck className="w-3 h-3 text-primary-200" />}
                          </div>
                        </div>

                        {/* Reaction Bar */}
                        <div className="flex items-center gap-1 mt-1 ml-1 flex-wrap">
                          {msg.reactions &&
                            Object.entries(msg.reactions).map(([emoji, uids], rIdx) => {
                              if (uids.length === 0) return null;
                              const userReacted = uids.includes(currentUid);
                              return (
                                <button
                                  key={`reaction-${messageKey}-${emoji}-${rIdx}`}
                                  onClick={() => handleToggleReaction(msg.id, emoji)}
                                  className={`px-1.5 py-0.5 rounded-full text-[11px] border flex items-center gap-1 transition ${
                                    userReacted
                                      ? 'bg-primary-50 dark:bg-primary-900/40 border-primary-300 text-primary-700 dark:text-primary-300'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="font-bold text-[10px]">{uids.length}</span>
                                </button>
                              );
                            })}

                          {/* Quick React & Reply Menu On Hover */}
                          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                            {['👍', '❤️', '💡', '🔥'].map((emoji, eIdx) => (
                              <button
                                key={`quick-emoji-${messageKey}-${emoji}-${eIdx}`}
                                onClick={() => handleToggleReaction(msg.id, emoji)}
                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full text-xs transition"
                              >
                                {emoji}
                              </button>
                            ))}

                            <button
                              onClick={() => setReplyingTo(msg)}
                              className="px-2 py-0.5 bg-slate-200/80 dark:bg-slate-700 rounded-full text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition"
                            >
                              Reply
                            </button>
                            
                            {isAdmin && (
                              <button
                                onClick={() => handleDeleteMessageForEveryone(msg.id)}
                                className="p-1 hover:bg-rose-200 dark:hover:bg-rose-900/50 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-full transition ml-1"
                                title="Delete for everyone"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* AI Typing Indicator */}

              <div ref={messagesEndRef} />
            </div>

            {/* SCROLL TO BOTTOM BUTTON */}
            <AnimatePresence>
              {showScrollButton && (
                <motion.button
                  initial={{ opacity: 0, y: 10, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.9 }}
                  onClick={scrollToBottom}
                  className="absolute bottom-24 right-6 p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-lg transition-colors z-30"
                  title="Scroll to bottom"
                >
                  <ArrowDown className="w-5 h-5" />
                </motion.button>
              )}
            </AnimatePresence>

            {/* Replying Banner */}
            {replyingTo && (
              <div className="px-4 py-2 bg-slate-200 dark:bg-slate-800 border-t border-slate-300 dark:border-slate-700 flex items-center justify-between text-xs">
                <div className="min-w-0 pr-2">
                  <span className="font-bold text-primary-600 dark:text-primary-400">
                    Replying to {replyingTo.senderName}:
                  </span>
                  <p className="truncate text-slate-600 dark:text-slate-300">{replyingTo.text}</p>
                </div>
                <button
                  onClick={() => setReplyingTo(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Bottom Attachment Popover Menu */}
            <AnimatePresence>
              {showAttachmentMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute bottom-20 left-4 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 p-2.5 grid grid-cols-2 gap-2 z-30 min-w-[220px]"
                >
                  <button
                    onClick={() => {
                      setShowAttachmentMenu(false);
                      setShowImageModal(true);
                    }}
                    className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-500" />
                    <span>Share Image</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowAttachmentMenu(false);
                      setShowPollCreator(true);
                    }}
                    className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                  >
                    <BarChart2 className="w-4 h-4 text-blue-500" />
                    <span>Create Poll</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Message Input Bar */}
            <div className="p-3 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-20 relative">
              {/* Mention Suggestions Popover */}
              <AnimatePresence>
                {showMentionMenu && mentionCandidates.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.12 }}
                    className="absolute bottom-full left-3 right-3 sm:left-4 sm:right-auto sm:w-96 mb-3 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden z-40"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <AtSign className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Mention in Group</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">
                        ↑↓ Navigate • ↵ Select
                      </span>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 p-1.5 custom-scrollbar">
                      {mentionCandidates.map((candidate, idx) => {
                        const isSelected = idx === selectedMentionIndex;
                        return (
                          <button
                            key={`${candidate.type}-${candidate.id}`}
                            type="button"
                            onMouseEnter={() => setSelectedMentionIndex(idx)}
                            onClick={() => insertMention(candidate)}
                            className={`w-full px-3 py-2 rounded-xl text-left flex items-center gap-3 transition-colors ${
                              isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-950 dark:text-indigo-100'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {candidate.type === 'all' ? (
                              <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                                <Users className="w-4 h-4" />
                              </div>
                            ) : (
                              <div className="relative shrink-0">
                                {candidate.photoURL ? (
                                  <img
                                    src={candidate.photoURL}
                                    alt={candidate.displayName || 'User'}
                                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                                    {(candidate.displayName || 'User').slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                {candidate.isOnline && (
                                  <span
                                    className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-800 rounded-full shadow-xs"
                                    title="Online now"
                                  />
                                )}
                              </div>
                            )}

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-xs truncate">
                                  @{candidate.displayName}
                                </span>
                                {candidate.isMe && (
                                  <span className="px-1.5 py-0.2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] rounded font-medium">
                                    You
                                  </span>
                                )}
                                {candidate.role === 'admin' && (
                                  <span className="px-1.5 py-0.2 bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 text-[10px] rounded font-bold">
                                    Admin
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {candidate.subtitle}
                              </p>
                            </div>

                            {isSelected && (
                              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0 hidden sm:inline">
                                Select
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => setShowAttachmentMenu(!showAttachmentMenu)}
                  className="p-2.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition flex-shrink-0"
                  title="Attach Media or Poll"
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInputText((prev) => (prev ? (prev.endsWith(' ') ? `${prev}@` : `${prev} @`) : '@'));
                    setShowMentionMenu(true);
                    setMentionQuery('');
                    setTimeout(() => {
                      inputRef.current?.focus();
                    }, 20);
                  }}
                  className="p-2.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition flex-shrink-0"
                  title="Mention member or @everyone"
                >
                  <AtSign className="w-5 h-5" />
                </button>

                <div className="flex-1 relative">
                  <input
                    ref={inputRef}
                    type="text"
                    disabled={isPostingRestricted || (isMuted && !isAdmin)}
                    placeholder={
                      isPostingRestricted
                        ? 'Posting is restricted to admins'
                        : isMuted && !isAdmin
                        ? 'You are muted'
                        : 'Type a message or @ to mention...'
                    }
                    value={inputText}
                    onChange={handleInputChange}
                    onKeyDown={handleInputKeyDown}
                    className={`w-full px-4 py-3 bg-slate-100 dark:bg-slate-800/80 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/40 transition ${
                      isPostingRestricted || (isMuted && !isAdmin) ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  />
                </div>

                {/* Voice Note or Send Button */}
                {isRecordingVoice ? (
                  <button
                    type="button"
                    onClick={stopVoiceRecordingAndSend}
                    className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-2xl shadow-lg transition animate-pulse flex items-center gap-1 text-xs font-bold"
                  >
                    <Mic className="w-4 h-4" />
                    <span>{recordingSeconds}s</span>
                  </button>
                ) : inputText.trim() ? (
                  <button
                    type="submit"
                    className="p-3 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-lg transition active:scale-95 flex-shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="p-3 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition flex-shrink-0"
                    title="Hold/Click to record voice note"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}
              </form>
            </div>
          </>
        ) : activeGroup && isInvitedToActive ? (
          <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-slate-950 overflow-hidden">
            {/* Top Header Bar for Invitation */}
            <div className="px-4 py-3 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-20 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setShowMobileChat(false)}
                  className="lg:hidden p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Back to Groups"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-3 min-w-0">
                  {renderGroupIcon(activeGroup, "w-10 h-10 text-xl")}

                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 dark:text-white text-base truncate">
                      {activeGroup.name}
                    </h2>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Group Invitation Pending</span>
                      <span>•</span>
                      <span>{activeGroup.subject}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Invitation Body */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center custom-scrollbar">
              <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl border border-amber-200/80 dark:border-amber-900/40 space-y-6 animate-in fade-in zoom-in-95">
                <div className="flex justify-center">
                  <div className="relative">
                    {renderGroupIcon(activeGroup, "w-20 h-20 text-4xl shadow-xl")}
                    <span className="absolute -bottom-1 -right-1 w-7 h-7 bg-amber-500 border-2 border-white dark:border-slate-800 rounded-full flex items-center justify-center text-white shadow-md">
                      <Mail className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-black rounded-full uppercase tracking-wider mb-2">
                    <Mail className="w-3.5 h-3.5" /> Group Invitation
                  </span>
                  <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-1">
                    {activeGroup.name}
                  </h3>
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-3">
                    Subject: {activeGroup.subject} • {activeGroup.memberCount} {activeGroup.memberCount === 1 ? 'member' : 'members'}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {activeGroup.description || 'You were invited to collaborate and study together in this study group.'}
                  </p>
                </div>

                <div className="p-4 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 rounded-2xl border border-amber-200/60 dark:border-amber-900/40 text-xs font-medium text-left flex items-start gap-3">
                  <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">You are invited to join this study group!</p>
                    <p className="text-slate-600 dark:text-slate-400">
                      Accepting gives you immediate access to chat, share notes, and join live study lounges. If you decline, this group will be removed from your My Groups list and a small notice will be sent to the group.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <button
                    onClick={() => handleAcceptInvitation(activeGroup)}
                    className="w-full sm:flex-1 py-3 px-6 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-emerald-500/25 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Accept Invitation 🎉
                  </button>
                  <button
                    onClick={() => handleDeclineInvitation(activeGroup)}
                    className="w-full sm:flex-1 py-3 px-6 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 font-bold text-sm rounded-xl border border-rose-200 dark:border-rose-800/60 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    Decline
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeGroup ? (
          <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-slate-950 overflow-hidden">
            {/* Top Header Bar for Preview */}
            <div className="px-4 py-3 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-20 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setShowMobileChat(false)}
                  className="lg:hidden p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Back to Groups"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-3 min-w-0">
                  {renderGroupIcon(activeGroup, "w-10 h-10 text-xl")}

                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 dark:text-white text-base truncate">
                      {activeGroup.name}
                    </h2>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5">
                      <span>Preview — Not Joined</span>
                      <span>•</span>
                      <span>{activeGroup.subject}</span>
                    </p>
                  </div>
                </div>
              </div>

            </div>

            {/* Preview Body */ }
            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center custom-scrollbar">
              <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-xl border border-slate-200/80 dark:border-slate-800 space-y-6">
                <div className="flex justify-center">
                  {renderGroupIcon(activeGroup, "w-20 h-20 text-4xl")}
                </div>

                <div>
                  <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-1">
                    {activeGroup.name}
                  </h3>
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-3">
                    Subject: {activeGroup.subject} • {activeGroup.memberCount} {activeGroup.memberCount === 1 ? 'member' : 'members'}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {activeGroup.description || 'Join this study group to connect with peers and solve problems together.'}
                  </p>
                </div>

                {activeGroup.joinRequests?.[currentUid] ? (
                  <div className="p-4 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 rounded-2xl border border-amber-200/60 dark:border-amber-900/40 text-xs font-medium text-left flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Your request to join <strong>&quot;{activeGroup.name}&quot;</strong> has been sent to the group admin. You will be able to enter and participate in chats as soon as the group admin approves your request!
                    </span>
                  </div>
                ) : (
                  <div className="p-4 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200 rounded-2xl border border-indigo-200/60 dark:border-indigo-900/40 text-xs font-medium text-left flex items-start gap-3">
                    <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Protected Study Group:</strong> In this group, nobody can send messages without joining, and nobody can join without asking the group admin for approval. Click <strong>Ask Group Admin to Join</strong> below to request access.
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  {activeGroup.joinRequests?.[currentUid] ? (
                    <button
                      disabled
                      className="w-full py-3 px-6 bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-sm rounded-xl cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Clock className="w-4 h-4" />
                      Request Pending Admin Approval ⏳
                    </button>
                  ) : (
                    <button
                      onClick={() => handleRequestToJoinGroup(activeGroup)}
                      className="w-full py-3 px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-indigo-500/25 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      Ask Group Admin to Join 📩
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-3xl bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4 shadow-lg shadow-indigo-500/10">
              <MessageSquare className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2">
              Select or Join a Study Group
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-6 leading-relaxed">
              You are not currently viewing any joined study group. Select a group from the left, explore public hubs, or paste a Group ID to get started!
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setActiveTab('explore')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/20 transition active:scale-95 flex items-center gap-2"
              >
                <Users className="w-4 h-4" />
                Explore Public Groups
              </button>
              <button
                onClick={() => setShowJoinByIdModal(true)}
                className="px-4 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition flex items-center gap-2"
              >
                <LinkIcon className="w-4 h-4" />
                Paste ID
              </button>
            </div>
          </div>
        )}
      </div>

      {/* JOIN GROUP BY ID / LINK MODAL */}
      <AnimatePresence>
        {showJoinByIdModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <LinkIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Join Group by ID or Link
                </h3>
                <button
                  onClick={() => setShowJoinByIdModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Paste the <strong className="text-slate-800 dark:text-white">Group ID</strong>, <strong className="text-slate-800 dark:text-white">Invite Code</strong>, or paste the entire <strong className="text-slate-800 dark:text-white">Group Invite Link</strong> to join directly.
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Group ID, Code, or Link *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="e.g. group_1752... or STUDY100 or https://..."
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleJoinGroupById();
                        }
                      }}
                      className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowJoinByIdModal(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleJoinGroupById()}
                    disabled={joiningById || !joinInput.trim()}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {joiningById ? 'Joining...' : 'Join Group'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREATE GROUP MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary-600" />
                  Create Study Group
                </h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. CBSE 10th Math Solvers"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Subject / Topic *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mathematics, Physics, Chemistry"
                    value={newGroupSubject}
                    onChange={(e) => setNewGroupSubject(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Description
                  </label>
                  <textarea
                    placeholder="What is this group about?"
                    value={newGroupDescription}
                    onChange={(e) => setNewGroupDescription(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500 h-20"
                  />
                </div>

                {/* Group Icon Selector (Emoji / Custom PNG/JPG / URL) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Group Icon
                  </label>
                  <div className="flex gap-2 mb-3 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setNewGroupIconType('emoji')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        newGroupIconType === 'emoji'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Emoji
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewGroupIconType('url')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        newGroupIconType === 'url'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Image URL
                    </button>
                  </div>

                  {newGroupIconType === 'emoji' && (
                    <div className="flex gap-2 flex-wrap">
                      {['🏆', '⚡', '🚀', '💻', '🧬', '📐', '📚', '🎯', '💡', '🎓', '🔬', '🎨'].map((emoji, eIdx) => (
                        <button
                          key={`new-group-emoji-${emoji}-${eIdx}`}
                          type="button"
                          onClick={() => setNewGroupEmoji(emoji)}
                          className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center border transition ${
                            newGroupEmoji === emoji
                              ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {newGroupIconType === 'url' && (
                    <input
                      type="url"
                      placeholder="https://example.com/logo.png"
                      value={newGroupIconUrl}
                      onChange={(e) => setNewGroupIconUrl(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  )}
                </div>

                {/* Public / Private Selector */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Group Privacy
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewGroupIsPublic(true)}
                      className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                        newGroupIsPublic
                          ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Globe className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="block text-xs font-bold">Public Group</span>
                        <span className="text-[10px] opacity-80 block leading-tight">Displayed in Explore Hubs.</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNewGroupIsPublic(false)}
                      className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                        !newGroupIsPublic
                          ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="block text-xs font-bold">Private Group</span>
                        <span className="text-[10px] opacity-80 block leading-tight">Hidden from Explore. Join via ID / Link.</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Member Selection: Add from Friends list or App Members */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Add Group Members & Friends (Optional)
                      </label>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                        Friends join immediately with zero permission required. App scholars receive an invitation to accept or decline.
                      </span>
                    </div>
                    {Object.keys(selectedGroupMembers).length > 0 && (
                      <span className="px-2 py-0.5 bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 rounded-full text-[10px] font-bold shrink-0">
                        {Object.keys(selectedGroupMembers).length} selected
                      </span>
                    )}
                  </div>

                  {/* Selected Members Chips */}
                  {Object.keys(selectedGroupMembers).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 p-2 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 max-h-24 overflow-y-auto custom-scrollbar">
                      {Object.values(selectedGroupMembers).map((m) => (
                        <span
                          key={`selected-${m.uid}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold shadow-xs ${
                            m.isFriend
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                              : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          <span className="truncate max-w-[120px]">{m.displayName}</span>
                          <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-white/70 dark:bg-black/30">
                            {m.isFriend ? 'Friend' : 'App Scholar'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroupMembers((prev) => {
                                const next = { ...prev };
                                delete next[m.uid];
                                return next;
                              });
                            }}
                            className="p-0.5 hover:bg-black/10 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Sub-Tabs: Friends vs All App Members */}
                  <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setMemberPickerTab('friends')}
                      className={`flex-1 py-1.5 rounded-lg transition flex items-center justify-center gap-1.5 ${
                        memberPickerTab === 'friends'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>My Friends ({friendsList.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemberPickerTab('all_members')}
                      className={`flex-1 py-1.5 rounded-lg transition flex items-center justify-center gap-1.5 ${
                        memberPickerTab === 'all_members'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      <span>All App Members ({appUsersList.length})</span>
                    </button>
                  </div>

                  {/* Search within candidate list */}
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder={memberPickerTab === 'friends' ? 'Search friends by name, Gmail, ID, or school...' : 'Search app scholars by name, Gmail, ID, or school...'}
                        value={memberPickerSearch}
                        onChange={(e) => setMemberPickerSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={refreshAppUsersList}
                      disabled={loadingMembers}
                      className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition cursor-pointer disabled:opacity-50"
                      title="Refresh scholars list"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingMembers ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {/* Candidates List */}
                  <div className="max-h-48 overflow-y-auto space-y-1.5 p-1 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-700/60 custom-scrollbar">
                    {loadingMembers ? (
                      <p className="text-center py-4 text-xs text-slate-400">Loading scholars & friends...</p>
                    ) : memberPickerTab === 'friends' ? (
                      friendsList.filter((f) => {
                        const q = memberPickerSearch.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          (f.displayName || '').toLowerCase().includes(q) ||
                          (f.email || '').toLowerCase().includes(q) ||
                          (f.sjTutorId || '').toLowerCase().includes(q) ||
                          (f.registrationNumber || '').toLowerCase().includes(q) ||
                          (f.institution || '').toLowerCase().includes(q)
                        );
                      }).length === 0 ? (
                        <div className="text-center py-5 px-3">
                          <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2">
                            <UserCheck className="w-4 h-4" />
                          </div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {friendsList.length === 0 ? 'No accepted friends yet' : 'No matching friends found'}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 max-w-xs mx-auto">
                            {friendsList.length === 0
                              ? 'Add members from "All App Members" tab or connect with study partners in 1-on-1 Friend Chat.'
                              : 'Try searching with a different name, Gmail, or SJ Tutor ID.'}
                          </p>
                          {friendsList.length === 0 && (
                            <button
                              type="button"
                              onClick={() => setMemberPickerTab('all_members')}
                              className="mt-2.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition shadow-xs inline-flex items-center gap-1.5"
                            >
                              <Users className="w-3 h-3" />
                              <span>Browse All App Members</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        friendsList
                          .filter((f) => {
                            const q = memberPickerSearch.toLowerCase().trim();
                            if (!q) return true;
                            return (
                              (f.displayName || '').toLowerCase().includes(q) ||
                              (f.email || '').toLowerCase().includes(q) ||
                              (f.sjTutorId || '').toLowerCase().includes(q) ||
                              (f.registrationNumber || '').toLowerCase().includes(q) ||
                              (f.institution || '').toLowerCase().includes(q)
                            );
                          })
                          .map((friend) => {
                            const isSelected = !!selectedGroupMembers[friend.uid];
                            return (
                              <div
                                key={`picker-friend-${friend.uid}`}
                                className={`flex items-center justify-between p-2 rounded-xl transition ${
                                  isSelected
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40'
                                    : 'bg-white dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-full overflow-hidden bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">
                                    {friend.photoURL ? (
                                      <img src={friend.photoURL} alt={friend.displayName} className="w-full h-full object-cover" />
                                    ) : (
                                      (friend.displayName?.charAt(0) || 'F').toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                                      <span>{friend.displayName}</span>
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                        Friend
                                      </span>
                                    </p>
                                    <span className="text-[10px] text-slate-400 block truncate">
                                      {friend.registrationNumber ? `ID: ${friend.registrationNumber} • ` : ''}
                                      {friend.institution ? `${friend.institution} • ` : ''}
                                      {friend.email || 'Friend on SJ Tutor AI'}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedGroupMembers((prev) => {
                                      const next = { ...prev };
                                      if (isSelected) {
                                        delete next[friend.uid];
                                      } else {
                                        next[friend.uid] = {
                                          uid: friend.uid,
                                          displayName: friend.displayName,
                                          photoURL: friend.photoURL,
                                          isFriend: true
                                        };
                                      }
                                      return next;
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 ${
                                    isSelected
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white'
                                  }`}
                                >
                                  {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                  <span>{isSelected ? 'Added' : 'Add'}</span>
                                </button>
                              </div>
                            );
                          })
                      )
                    ) : (
                      appUsersList.filter((u) => {
                        const q = memberPickerSearch.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          (u.displayName || '').toLowerCase().includes(q) ||
                          (u.email || '').toLowerCase().includes(q) ||
                          (u.sjTutorId || '').toLowerCase().includes(q) ||
                          (u.registrationNumber || '').toLowerCase().includes(q) ||
                          (u.institution || '').toLowerCase().includes(q)
                        );
                      }).length === 0 ? (
                        <div className="text-center py-5 text-xs text-slate-400 px-3">
                          {memberPickerSearch.includes('@')
                            ? `No registered account found for ${memberPickerSearch.trim()}. Ask them to sign in once, then refresh.`
                            : 'No matching app scholars found.'}
                        </div>
                      ) : (
                        appUsersList
                          .filter((u) => {
                            const q = memberPickerSearch.toLowerCase().trim();
                            if (!q) return true;
                            return (
                              (u.displayName || '').toLowerCase().includes(q) ||
                              (u.email || '').toLowerCase().includes(q) ||
                              (u.sjTutorId || '').toLowerCase().includes(q) ||
                              (u.registrationNumber || '').toLowerCase().includes(q) ||
                              (u.institution || '').toLowerCase().includes(q)
                            );
                          })
                          .map((user) => {
                            const isSelected = !!selectedGroupMembers[user.uid];
                            const isAlreadyFriend = friendsList.some((f) => f.uid === user.uid);
                            return (
                              <div
                                key={`picker-user-${user.uid}`}
                                className={`flex items-center justify-between p-2 rounded-xl transition ${
                                  isSelected
                                    ? 'bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/40'
                                    : 'bg-white dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                                    {user.photoURL ? (
                                      <img src={user.photoURL} alt={user.displayName} className="w-full h-full object-cover" />
                                    ) : (
                                      (user.displayName?.charAt(0) || 'U').toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                                      <span>{user.displayName}</span>
                                      {isAlreadyFriend ? (
                                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                          Friend
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                                          App Scholar
                                        </span>
                                      )}
                                    </p>
                                    <span className="text-[10px] text-slate-400 block truncate">
                                      {user.registrationNumber ? `ID: ${user.registrationNumber}` : user.email || 'SJ Tutor Scholar'}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedGroupMembers((prev) => {
                                      const next = { ...prev };
                                      if (isSelected) {
                                        delete next[user.uid];
                                      } else {
                                        next[user.uid] = {
                                          uid: user.uid,
                                          displayName: user.displayName,
                                          photoURL: user.photoURL,
                                          isFriend: isAlreadyFriend
                                        };
                                      }
                                      return next;
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 ${
                                    isSelected
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white'
                                  }`}
                                >
                                  {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                  <span>{isSelected ? (isAlreadyFriend ? 'Added' : 'Invited') : (isAlreadyFriend ? 'Add' : 'Invite')}</span>
                                </button>
                              </div>
                            );
                          })
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isCreatingGroup}
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isCreatingGroup}
                  onClick={handleCreateGroupSubmit}
                  className="px-5 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-lg transition active:scale-95 flex items-center gap-2"
                >
                  {isCreatingGroup ? 'Creating Squad...' : 'Create Squad'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EDIT GROUP SETTINGS MODAL */}
      <AnimatePresence>
        {showEditModal && activeGroup && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Settings className="w-5 h-5 text-indigo-500" />
                  Edit Group Settings
                </h3>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Subject / Topic *
                  </label>
                  <input
                    type="text"
                    value={editGroupSubject}
                    onChange={(e) => setEditGroupSubject(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Description
                  </label>
                  <textarea
                    value={editGroupDescription}
                    onChange={(e) => setEditGroupDescription(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500 h-20"
                  />
                </div>

                {/* Edit Group Icon */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Group Icon
                  </label>
                  <div className="flex gap-2 mb-3 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setEditGroupIconType('emoji')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        editGroupIconType === 'emoji'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Emoji
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditGroupIconType('url')}
                      className={`flex-1 py-1.5 rounded-lg transition ${
                        editGroupIconType === 'url'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Image URL
                    </button>
                  </div>

                  {editGroupIconType === 'emoji' && (
                    <div className="flex gap-2 flex-wrap">
                      {['🏆', '⚡', '🚀', '💻', '🧬', '📐', '📚', '🎯', '💡', '🎓', '🔬', '🎨'].map((emoji, eIdx) => (
                        <button
                          key={`edit-group-emoji-${emoji}-${eIdx}`}
                          type="button"
                          onClick={() => setEditGroupIconEmoji(emoji)}
                          className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center border transition ${
                            editGroupIconEmoji === emoji
                              ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {editGroupIconType === 'url' && (
                    <input
                      type="url"
                      placeholder="https://example.com/logo.png"
                      value={editGroupIconUrl}
                      onChange={(e) => setEditGroupIconUrl(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  )}
                </div>

                {/* Edit Privacy */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Privacy Setting
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditGroupIsPublic(true)}
                      className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                        editGroupIsPublic
                          ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Globe className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="block text-xs font-bold">Public Group</span>
                        <span className="text-[10px] opacity-80 block leading-tight">Show in Explore Hubs.</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditGroupIsPublic(false)}
                      className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                        !editGroupIsPublic
                          ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="block text-xs font-bold">Private Group</span>
                        <span className="text-[10px] opacity-80 block leading-tight">Hide from Explore Hubs.</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Admin Permissions & Controls */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Group Permissions & Controls
                  </label>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        Only Admins Can Send Messages
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                        Restrict non-admin members from posting messages in group chat.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditOnlyAdminsCanPost(!editOnlyAdminsCanPost)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        editOnlyAdminsCanPost ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          editOnlyAdminsCanPost ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        Only Admins Can Edit Group Info
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                        Only group owners and admins can update icon, description, or permissions.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditOnlyAdminsCanEditInfo(!editOnlyAdminsCanEditInfo)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        editOnlyAdminsCanEditInfo ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          editOnlyAdminsCanEditInfo ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* All Group Options & Integrated Tools */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Group Tools & Quick Actions
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {/* QR Code Pass */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowEditModal(false);
                        setShowQRPassModal(true);
                      }}
                      className="p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-left transition group cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <QrCode className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 truncate">QR Pass & Poster</span>
                        <span className="text-[10px] text-slate-400 block truncate">Scan-to-join card</span>
                      </div>
                    </button>

                    {/* Chat Wallpaper Customizer */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowEditModal(false);
                        setShowBgModal(true);
                      }}
                      className="p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-left transition group cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Palette className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 truncate">Chat Wallpaper</span>
                        <span className="text-[10px] text-slate-400 block truncate">AI Art & Atmosphere</span>
                      </div>
                    </button>

                    {/* Create Poll */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowEditModal(false);
                        setShowPollCreator(true);
                      }}
                      className="p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-left transition group cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <BarChart2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 truncate">Create Poll</span>
                        <span className="text-[10px] text-slate-400 block truncate">Ask member votes</span>
                      </div>
                    </button>

                    {/* Join Requests */}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowEditModal(false);
                          setShowRequestsModal(true);
                        }}
                        className="p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-left transition group cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <UserPlus className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 truncate">Join Requests</span>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {activeGroup.joinRequests ? `${Object.keys(activeGroup.joinRequests).length} pending` : 'Review approvals'}
                          </span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* Share Link & ID in Settings */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Group Link & Invite Code
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const slugOrId = activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id;
                        const shareUrl = `${window.location.origin}/groups/${slugOrId}`;
                        navigator.clipboard.writeText(shareUrl);
                        triggerToast('Copied Group Link! 🔗', `Direct group link copied: ${shareUrl}`, 'Important Alerts');
                      }}
                      className="flex-1 py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border border-indigo-200/60 dark:border-indigo-800/60"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Copy Group Link
                    </button>

                    {activeGroup.inviteCode && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(activeGroup.inviteCode || '');
                          triggerToast('Invite Code Copied!', 'Invite code copied to clipboard.', 'Important Alerts');
                        }}
                        className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border border-slate-200 dark:border-slate-700"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {activeGroup.inviteCode}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveGroupSettings}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-lg transition active:scale-95 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREATE POLL MODAL */}
      <AnimatePresence>
        {showPollCreator && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-blue-500" />
                  Create Group Poll
                </h3>
                <button
                  onClick={() => setShowPollCreator(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Poll Question *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Which date is best for mock exam?"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Options *
                  </label>
                  <div className="space-y-2">
                    {pollOptions.map((opt, idx) => (
                      <div key={`poll-opt-input-${idx}`} className="flex gap-2">
                        <input
                          type="text"
                          placeholder={`Option ${idx + 1}`}
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...pollOptions];
                            newOpts[idx] = e.target.value;
                            setPollOptions(newOpts);
                          }}
                          className="flex-1 px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            onClick={() =>
                              setPollOptions(pollOptions.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {pollOptions.length < 5 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions([...pollOptions, ''])}
                      className="mt-2 text-xs text-primary-600 dark:text-primary-400 font-bold hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Option
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setShowPollCreator(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreatePollSubmit}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-lg transition active:scale-95"
                >
                  Post Poll
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SHARE IMAGE MODAL */}
      <AnimatePresence>
        {showImageModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-emerald-500" />
                  Share Image
                </h3>
                <button
                  onClick={() => setShowImageModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Upload Image *
                  </label>
                  {selectedImage ? (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                      <img src={selectedImage} alt="Preview" className="w-full h-40 object-cover" />
                      <button
                        onClick={() => setSelectedImage(null)}
                        className="absolute top-2 right-2 p-1 bg-black/50 hover:bg-black/70 text-white rounded-full"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <ImageIcon className="w-8 h-8 text-slate-400 mb-2" />
                        <p className="mb-2 text-sm text-slate-500 dark:text-slate-400"><span className="font-semibold">Click to upload</span></p>
                      </div>
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                    </label>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setShowImageModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateImageSubmit}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-lg transition active:scale-95"
                >
                  Send Image
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* JOIN REQUESTS MODAL */}
      <AnimatePresence>
        {showRequestsModal && activeGroup && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh]"
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-amber-500" />
                  Join Requests for {activeGroup.name}
                </h3>
                <button
                  onClick={() => setShowRequestsModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto">
                {!activeGroup.joinRequests || Object.keys(activeGroup.joinRequests).length === 0 ? (
                  <div className="text-center py-10">
                    <UserPlus className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Pending Requests</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Share the group link to invite more members.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {Object.values(activeGroup.joinRequests).map((req, reqIdx) => (
                      <div key={req.uid || `join-req-modal-${reqIdx}`} className="flex items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700/50">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-amber-100 flex items-center justify-center text-sm font-bold text-amber-700 shrink-0">
                            {req.photoURL ? <img src={req.photoURL} alt={req.displayName || 'User'} className="w-full h-full object-cover" /> : (req.displayName?.charAt(0) || 'U').toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{req.displayName}</p>
                            <span className="text-xs text-slate-400 block">{new Date(req.requestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleApproveJoinRequest(activeGroup.id, req)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleDeclineJoinRequest(activeGroup.id, req.uid)}
                            className="px-3 py-1.5 bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-200 dark:hover:bg-rose-900/50 rounded-xl text-xs font-bold transition shadow-sm"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* GROUP INFO DRAWER */}
      <AnimatePresence>
        {showGroupInfo && activeGroup && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-end">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-y-auto"
            >
              {/* Header Banner */}
              <div
                className={`p-6 bg-gradient-to-br ${
                  activeGroup.bgColor || 'from-primary-500 to-amber-600'
                } text-white relative`}
              >
                <button
                  onClick={() => setShowGroupInfo(false)}
                  className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 text-white rounded-full transition"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="mb-3">
                  {renderGroupIcon(activeGroup, "w-16 h-16 text-3xl")}
                </div>

                <h3 className="text-xl font-black">{activeGroup.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-xs opacity-90">{activeGroup.subject}</p>
                  <span>•</span>
                  {activeGroup.isPublic ? (
                    <span className="px-2 py-0.5 bg-white/20 backdrop-blur-md rounded-md text-[10px] font-bold flex items-center gap-1">
                      <Globe className="w-3 h-3" /> Public
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-black/30 backdrop-blur-md rounded-md text-[10px] font-bold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Private
                    </span>
                  )}
                </div>
              </div>

              {/* Details Body */}
              <div className="p-6 space-y-6 flex-1">
                {/* Switch to User-to-User Chat (if only 2 members) */}
                {activeGroup.memberCount === 2 && (
                  <button
                    onClick={() => {
                      const otherMember = Object.values(activeGroup.members || {}).find(
                        (m) => m.uid !== currentUid && m.uid !== userUid
                      );
                      if (otherMember) {
                        setShowGroupInfo(false);
                        setTargetDirectUser({ uid: otherMember.uid, displayName: otherMember.displayName, photoURL: otherMember.photoURL });
                        setGroupsMainTab('direct_chat');
                      }
                    }}
                    className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl font-bold text-xs shadow-lg shadow-amber-500/20 transition flex items-center justify-center gap-2"
                  >
                    <MessageSquare className="w-5 h-5" />
                    Switch to 1-on-1 Chat
                  </button>
                )}

                {/* Admin/Owner Settings Button */}
                {(activeGroup.createdBy === currentUid || (userUid && activeGroup.createdBy === userUid) || activeGroup.members?.[currentUid]?.role === 'admin' || (userUid && activeGroup.members?.[userUid]?.role === 'admin')) && (
                  <button
                    onClick={handleOpenEditModal}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700"
                  >
                    <Settings className="w-4 h-4 text-indigo-500" />
                    Edit Group Settings & Privacy
                  </button>
                )}

                {/* Group Options & Quick Actions */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Group Options & Tools
                  </h4>

                  <div className="grid grid-cols-1 gap-2">
                    {/* Join Requests Option */}
                    {isAdmin && (
                      <button
                        onClick={() => {
                          setShowGroupInfo(false);
                          setShowRequestsModal(true);
                        }}
                        className="w-full p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-left transition group cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                            <UserPlus className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition truncate">
                              Join Requests
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              Review pending member approvals
                            </span>
                          </div>
                        </div>

                        {activeGroup.joinRequests && Object.keys(activeGroup.joinRequests).length > 0 ? (
                          <span className="px-2 py-0.5 bg-rose-500 text-white text-[10px] font-extrabold rounded-full shrink-0 shadow-sm animate-pulse">
                            {Object.keys(activeGroup.joinRequests).length} pending
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold px-2 py-0.5 bg-slate-200/60 dark:bg-slate-700/60 rounded-full shrink-0">
                            0 pending
                          </span>
                        )}
                      </button>
                    )}

                    {/* QR Code Pass Option */}
                    <button
                      onClick={() => {
                        setShowGroupInfo(false);
                        setShowQRPassModal(true);
                      }}
                      className="w-full p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-left transition group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <QrCode className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition truncate">
                            Group QR Pass & Poster
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Scan-to-join pass & high-res share poster
                          </span>
                        </div>
                      </div>
                      <span className="text-xs text-indigo-600 dark:text-indigo-400 font-bold shrink-0">
                        Open
                      </span>
                    </button>

                    {/* Chat Wallpaper Customizer Option */}
                    <button
                      onClick={() => {
                        setShowGroupInfo(false);
                        setShowBgModal(true);
                      }}
                      className="w-full p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-left transition group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Palette className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition truncate">
                            Chat Wallpaper & Atmosphere
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            AI art, study aesthetics & gradients
                          </span>
                        </div>
                      </div>
                      {(currentGroupBg?.imageUrl || currentGroupBg?.bgColor) ? (
                        <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold rounded-full shrink-0">
                          Active
                        </span>
                      ) : (
                        <span className="text-xs text-amber-600 dark:text-amber-400 font-bold shrink-0">
                          Theme
                        </span>
                      )}
                    </button>

                    {/* Create Poll Option */}
                    <button
                      onClick={() => {
                        setShowGroupInfo(false);
                        setShowPollCreator(true);
                      }}
                      className="w-full p-3 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-left transition group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <BarChart2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition truncate">
                            Create Group Poll
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Ask questions and collect member votes
                          </span>
                        </div>
                      </div>
                      <span className="text-xs text-blue-600 dark:text-blue-400 font-bold shrink-0">
                        Create
                      </span>
                    </button>
                  </div>
                </div>

                {/* Pending Join Requests Quick List (For Owner/Admin) */}
                {(activeGroup.createdBy === currentUid || (userUid && activeGroup.createdBy === userUid) || activeGroup.members?.[currentUid]?.role === 'admin' || (userUid && activeGroup.members?.[userUid]?.role === 'admin')) && activeGroup.joinRequests && Object.keys(activeGroup.joinRequests).length > 0 && (
                  <div className="p-4 bg-amber-50/90 dark:bg-amber-950/40 rounded-2xl border border-amber-200 dark:border-amber-900/50 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-600" />
                      Pending Join Requests ({Object.keys(activeGroup.joinRequests).length})
                    </h4>
                    <div className="space-y-2">
                      {Object.values(activeGroup.joinRequests).map((req, reqIdx) => (
                        <div key={req.uid || `join-req-quick-${reqIdx}`} className="flex items-center justify-between gap-2 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-100 dark:border-amber-900/30">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-amber-100 flex items-center justify-center text-xs font-bold text-amber-700 shrink-0">
                              {req.photoURL ? <img src={req.photoURL} alt={req.displayName || 'User'} className="w-full h-full object-cover" /> : (req.displayName?.charAt(0) || 'U').toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{req.displayName}</p>
                              <span className="text-[10px] text-slate-400 block">{new Date(req.requestedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => handleApproveJoinRequest(activeGroup.id, req)}
                              className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-sm cursor-pointer"
                              title="Approve Request"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeclineJoinRequest(activeGroup.id, req.uid)}
                              className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition shadow-sm cursor-pointer"
                              title="Decline Request"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Description
                  </h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {activeGroup.description}
                  </p>
                </div>

                {/* Personal Chat Background Settings */}
                <div className="space-y-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-amber-500" />
                      Personal Wallpaper
                    </h4>
                    {(currentGroupBg?.imageUrl || currentGroupBg?.bgColor) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 rounded-full">
                        Personal
                      </span>
                    )}
                  </div>
                  
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Customize your personal wallpaper for this group (visible only on your screen). Set AI art, aesthetic wallpapers, or gradients.
                  </p>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setShowGroupInfo(false);
                        setShowBgModal(true);
                      }}
                      className="flex-1 py-2.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <Brush className="w-3.5 h-3.5" />
                      Customize Wallpaper
                    </button>

                    {(currentGroupBg?.imageUrl || currentGroupBg?.bgColor) && (
                      <button
                        onClick={handleClearGroupBgSettings}
                        className="py-2.5 px-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold transition border border-rose-200 dark:border-rose-800/60"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Share Group Link & Group ID */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Group Share & Invite Link
                    </h4>
                    <button
                      onClick={() => {
                        setShowGroupInfo(false);
                        setShowQRPassModal(true);
                      }}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Full QR Pass
                    </button>
                  </div>

                  <div className="flex justify-center p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <QRCodeSVG 
                      value={`${window.location.origin}/${activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id}`}
                      size={150}
                      level="H"
                      className="rounded-lg shadow-sm"
                    />
                  </div>

                  <button
                    onClick={() => {
                      const slugOrId = activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id;
                      const shareUrl = `${window.location.origin}/groups/${slugOrId}`;
                      navigator.clipboard.writeText(shareUrl);
                      triggerToast('Copied Group Link! 🔗', 'Share this link with any student. When opened, they can Accept or Decline your invitation.', 'Important Alerts');
                    }}
                    className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 active:scale-95"
                  >
                    <Share2 className="w-4 h-4" />
                    Copy Group Invite Link
                  </button>

                  <div className="p-3 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">Group URL / ID:</span>
                      <div className="flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200 font-bold">
                        <span className="max-w-[140px] truncate">/groups/{activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id}</span>
                        <button
                          onClick={() => {
                            const slugOrId = activeGroup.slug || formatGroupSlug(activeGroup.name) || activeGroup.id;
                            const shareUrl = `${window.location.origin}/groups/${slugOrId}`;
                            navigator.clipboard.writeText(shareUrl);
                            triggerToast('Group Link Copied!', `${shareUrl} copied to clipboard.`, 'Important Alerts');
                          }}
                          className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition text-indigo-600 dark:text-indigo-400"
                          title="Copy Group Link"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {activeGroup.inviteCode && (
                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">Invite Code:</span>
                        <div className="flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200 font-bold">
                          <span>{activeGroup.inviteCode}</span>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(activeGroup.inviteCode || '');
                              triggerToast('Invite Code Copied!', 'Invite code copied to clipboard.', 'Important Alerts');
                            }}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition text-indigo-600 dark:text-indigo-400"
                            title="Copy Invite Code"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Invite by Gmail, SJ Tutor ID, Registration ID, or Name */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Invite by Gmail, SJ Tutor ID, or Name
                  </h4>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Enter Gmail, SJ Tutor ID, or name..."
                      value={inviteRegId}
                      onChange={(e) => setInviteRegId(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !inviting && inviteRegId.trim()) {
                          e.preventDefault();
                          handleInviteUser();
                        }
                      }}
                      className="flex-1 bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs px-3 py-2.5 focus:ring-2 focus:ring-primary-500 outline-none placeholder:text-slate-400 text-slate-800 dark:text-white"
                    />
                    <button
                      onClick={handleInviteUser}
                      disabled={inviting || !inviteRegId.trim()}
                      className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {inviting ? 'Sending...' : 'Invite'}
                    </button>
                  </div>
                </div>

                {/* Members List */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Group Members ({activeGroup.memberCount})
                    </h4>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      {onlineMembersCount} Online
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeGroup.members &&
                      Object.values(activeGroup.members).map((m, mIdx) => {
                        const isSelf = m.uid === currentUid || (userUid && m.uid === userUid);
                        const isOwner = m.uid === activeGroup.createdBy;
                        const isOwnerOrAdmin =
                          activeGroup.createdBy === currentUid ||
                          (userUid && activeGroup.createdBy === userUid) ||
                          activeGroup.members?.[currentUid]?.role === 'admin' ||
                          (userUid && activeGroup.members?.[userUid]?.role === 'admin');

                        const canRemove = isOwnerOrAdmin && !isSelf && !isOwner;
                        const isOnline = isMemberOnline(m);

                        return (
                          <div
                            key={m.uid || `member-item-${mIdx}`}
                            className="flex items-center gap-3 p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800"
                          >
                            <div className="relative flex-shrink-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-primary-100 flex items-center justify-center text-xs font-bold text-primary-700">
                                {m.photoURL ? (
                                  <img src={m.photoURL} alt={m.displayName || 'Member'} className="w-full h-full object-cover" />
                                ) : (
                                  (m.displayName?.charAt(0) || 'U').toUpperCase()
                                )}
                              </div>
                              {isOnline && (
                                <span
                                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-800 rounded-full shadow-xs flex items-center justify-center"
                                  title="Online / Active now"
                                >
                                  <span className="w-1 h-1 rounded-full bg-white opacity-80" />
                                </span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-slate-800 dark:text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{m.displayName}</span>
                                {isSelf && <span className="text-[10px] text-slate-400 font-normal shrink-0">(You)</span>}
                                {isOnline ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded-full border border-emerald-200/60 dark:border-emerald-800/40 shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Online
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 font-normal shrink-0">Offline</span>
                                )}
                              </p>
                              <span className="text-[10px] text-slate-400 block">
                                {isOnline
                                  ? 'Active within last 5m'
                                  : m.lastActive
                                  ? `Active ${
                                      Math.floor((Date.now() - m.lastActive) / 60000) < 60
                                        ? `${Math.max(1, Math.floor((Date.now() - m.lastActive) / 60000))}m ago`
                                        : new Date(m.lastActive).toLocaleDateString()
                                    }`
                                  : `Joined ${new Date(m.joinedAt).toLocaleDateString()}`}
                              </span>
                            </div>

                            {isOwner ? (
                              <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold rounded-md shrink-0">
                                Owner
                              </span>
                            ) : m.role === 'admin' ? (
                              <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold rounded-md shrink-0">
                                Admin
                              </span>
                            ) : null}

                            {!isSelf && (
                              <button
                                onClick={() => {
                                  setShowGroupInfo(false);
                                  setTargetDirectUser({ uid: m.uid, displayName: m.displayName, photoURL: m.photoURL });
                                  setGroupsMainTab('direct_chat');
                                }}
                                className="p-1.5 bg-amber-500/10 hover:bg-amber-500 hover:text-slate-950 text-amber-600 dark:text-amber-400 rounded-xl transition text-[10px] font-bold flex items-center gap-1 shrink-0"
                                title={`Direct message ${m.displayName}`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Message</span>
                              </button>
                            )}

                            {isOwnerOrAdmin && !isSelf && !isOwner && (
                              <button
                                onClick={() => handleToggleMemberRole(activeGroup, m.uid, m.role)}
                                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition shrink-0"
                                title={m.role === 'admin' ? "Demote to Member" : "Promote to Admin"}
                              >
                                {m.role === 'admin' ? <Shield className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                              </button>
                            )}

                            {isOwnerOrAdmin && !isSelf && !isOwner && (
                              <button
                                onClick={() => handleToggleMemberMessaging(activeGroup, m.uid, m.canMessage !== false)}
                                className={`p-1.5 rounded-xl transition shrink-0 ${
                                  m.canMessage === false 
                                    ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400' 
                                    : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-rose-500'
                                }`}
                                title={m.canMessage === false ? "Unmute Member" : "Mute Member"}
                              >
                                {m.canMessage === false ? <MessageSquare className="w-4 h-4" /> : <MessageSquareOff className="w-4 h-4" />}
                              </button>
                            )}

                            {canRemove && (
                              <button
                                onClick={() => handleRemoveMember(activeGroup, m.uid, m.displayName)}
                                className="p-1.5 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl transition shrink-0"
                                title={`Remove ${m.displayName} from group`}
                              >
                                <UserX className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Delete (Owner only) / Leave (User only) Buttons */}
                <div className="space-y-3">
                  {!isOwner ? (
                    <button
                      onClick={() => {
                        handleToggleJoinGroup(activeGroup);
                        setShowGroupInfo(false);
                      }}
                      className="w-full py-3 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-2xl text-xs font-bold transition flex items-center justify-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      Leave Group
                    </button>
                  ) : (
                    <button
                      onClick={() => handleDeleteGroup(activeGroup)}
                      className="w-full py-3 bg-red-600 hover:bg-red-700 text-white rounded-2xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Group
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* GROUP QR PASS MODAL */}
      <AnimatePresence>
        {showQRPassModal && activeGroup && (
          <GroupQRModal
            group={activeGroup}
            currentUserName={currentName}
            onClose={() => setShowQRPassModal(false)}
          />
        )}
      </AnimatePresence>

      {/* GROUP QR SCANNER MODAL */}
      <AnimatePresence>
        {showQRScannerModal && (
          <GroupQRScannerModal
            currentUserId={currentUid || userUid || ''}
            userProfile={userProfile}
            onJoinedGroup={(joinedGroup) => {
              setGroups((prev) => {
                const exists = prev.some((g) => g.id === joinedGroup.id);
                if (exists) {
                  return prev.map((g) => (g.id === joinedGroup.id ? joinedGroup : g));
                }
                return [joinedGroup, ...prev];
              });
              setActiveGroupId(joinedGroup.id);
              setShowMobileChat(true);
            }}
            onClose={() => setShowQRScannerModal(false)}
          />
        )}
      </AnimatePresence>

      {/* CHAT BACKGROUND CUSTOMIZER MODAL */}
      <AnimatePresence>
        {showBgModal && activeGroup && (
          <ChatBackgroundModal
            title={`Personal Wallpaper for "${activeGroup.name}"`}
            subtitle="Personal to your account (only visible to you). Generate with Gemini AI, pick aesthetic study wallpapers, or set color gradients"
            currentBgImage={currentGroupBg?.imageUrl || ''}
            currentBgColor={currentGroupBg?.bgColor || ''}
            currentOverlayOpacity={currentGroupBg?.overlayOpacity ?? 0.45}
            currentBlur={currentGroupBg?.blur ?? 0}
            onSave={(settings) => {
              handleSaveGroupBgSettings(settings);
            }}
            onClear={() => {
              handleClearGroupBgSettings();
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
                  Enlarged Image Preview
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={previewMediaUrl}
                    download="study-attachment.jpg"
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer"
                    title="Download Attachment"
                  >
                    <Download className="w-5 h-5" />
                  </a>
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
    </div>
  );
};

export default GroupsView;
