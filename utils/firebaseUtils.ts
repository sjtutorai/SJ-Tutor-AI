import { doc, getDoc, setDoc, collection, getDocs, increment, deleteDoc, query, where, serverTimestamp, onSnapshot, orderBy, limit, updateDoc, writeBatch, arrayUnion } from "firebase/firestore";
import { db, auth } from "../firebaseConfig";
import { UserProfile, HistoryItem, LeaderboardEntry, StudyGroup, GroupMessage, GroupMember, Friendship, DirectChat, DirectMessage, UserTimerState, StudySessionRecord, SmartTimetable } from "../types";


export const saveProfileToFirestore = async (uid: string, profile: Partial<UserProfile>) => {
  try {
    const userDocRef = doc(db, "users", uid);
    const sanitized = sanitizeForFirestore(profile);
    await setDoc(userDocRef, { ...sanitized, updatedAt: serverTimestamp() }, { merge: true });
    
    // Maintain immediate local cache
    try {
      const existingRaw = localStorage.getItem(`profile_${uid}`);
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      localStorage.setItem(`profile_${uid}`, JSON.stringify({ ...existing, ...sanitized }));
    } catch (lsErr) {
      console.warn("Could not update profile cache in localStorage:", lsErr);
    }
    return true;
  } catch (error: any) {
    const isOffline = !navigator.onLine || (error && error.message && error.message.includes("offline"));
    if (isOffline) {
      console.warn("Saving profile to Firestore skipped or deferred because the client is offline:", error?.message || error);
    } else {
      console.error("Error saving profile to Firestore:", error);
    }
    return false;
  }
};

export const getProfileFromFirestore = async (uid: string): Promise<UserProfile | null> => {
  try {
    const userDocRef = doc(db, "users", uid);
    const docSnap = await getDoc(userDocRef);
    if (docSnap.exists()) {
      const data = docSnap.data() as UserProfile;
      const profile = {
        ...data,
        isRegisteredInFirestore: true,
        hasCompletedOnboarding: data.hasCompletedOnboarding ?? true,
      };
      try {
        localStorage.setItem(`profile_${uid}`, JSON.stringify(profile));
      } catch (lsErr) {
        console.warn("Could not cache profile in localStorage:", lsErr);
      }
      return profile;
    }
    return null;
  } catch (error: any) {
    const isOffline = !navigator.onLine || (error && error.message && error.message.includes("offline"));
    if (isOffline) {
      console.warn("Fetching profile from Firestore failed because the client is offline:", error?.message || error);
    } else {
      console.error("Error fetching profile from Firestore:", error);
    }
    return null;
  }
};

export const sanitizeForFirestore = <T>(data: T): T => {
  if (data === undefined || data === null) return data;
  try {
    return JSON.parse(JSON.stringify(data));
  } catch (e) {
    console.warn("Error sanitizing data for Firestore:", e);
    return data;
  }
};

export const OFFLINE_RECENT_HISTORY_KEY = "sjtutor_offline_recent_history";

export const getDeletedHistoryIds = (uid?: string | null): Set<string> => {
  try {
    const key = uid && uid !== "guest" ? `deleted_history_${uid}` : "deleted_history_guest";
    const raw = localStorage.getItem(key);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set<string>(arr);
      }
    }
  } catch (e) {
    console.warn("Could not read deleted history IDs:", e);
  }
  return new Set<string>();
};

export const recordDeletedHistoryId = (uid: string | null | undefined, itemId: string) => {
  try {
    const key = uid && uid !== "guest" ? `deleted_history_${uid}` : "deleted_history_guest";
    const existing = getDeletedHistoryIds(uid);
    existing.add(itemId);
    localStorage.setItem(key, JSON.stringify(Array.from(existing)));
  } catch (e) {
    console.warn("Could not record deleted history ID:", e);
  }
};

export const getOfflineRecentHistory = (uid?: string | null): HistoryItem[] => {
  const deletedIds = getDeletedHistoryIds(uid);
  try {
    const specificKey = uid && uid !== "guest" ? `history_${uid}` : "history_guest";
    const userSpecific = localStorage.getItem(specificKey);
    if (userSpecific) {
      const parsed = JSON.parse(userSpecific);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .filter((i) => !deletedIds.has(i.id))
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 10);
      }
    }
    const globalOffline = localStorage.getItem(OFFLINE_RECENT_HISTORY_KEY);
    if (globalOffline) {
      const parsed = JSON.parse(globalOffline);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .filter((i) => !deletedIds.has(i.id))
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 10);
      }
    }
  } catch (e) {
    console.warn("Could not read offline recent history:", e);
  }
  return [];
};

export const saveOfflineRecentHistory = (items: HistoryItem[], uid?: string | null) => {
  try {
    const deletedIds = getDeletedHistoryIds(uid);
    const cleanItems = items.filter((i) => !deletedIds.has(i.id));
    const top10 = cleanItems.slice().sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);
    localStorage.setItem(OFFLINE_RECENT_HISTORY_KEY, JSON.stringify(top10));
    if (uid && uid !== "guest") {
      localStorage.setItem(`history_${uid}`, JSON.stringify(cleanItems));
    }
  } catch (e) {
    console.warn("Could not cache offline recent history:", e);
  }
};

export const saveHistoryItemToFirestore = async (uid: string, item: HistoryItem) => {
  // Never save an item that has been explicitly deleted
  const deletedIds = getDeletedHistoryIds(uid);
  if (deletedIds.has(item.id)) {
    return false;
  }

  // Always ensure recent 10 history items are cached offline
  try {
    const currentCached = getOfflineRecentHistory(uid);
    const existingIndex = currentCached.findIndex((i) => i.id === item.id);
    let updatedOffline: HistoryItem[];
    if (existingIndex >= 0) {
      updatedOffline = currentCached.map((i) => (i.id === item.id ? item : i));
    } else {
      updatedOffline = [item, ...currentCached];
    }
    saveOfflineRecentHistory(updatedOffline, uid);
  } catch (e) {
    console.warn("Error updating offline cache during saveHistoryItemToFirestore:", e);
  }

  if (!uid || uid === "guest") return true;
  try {
    const docRef = doc(db, "users", uid, "history", item.id);
    const cleanItem = sanitizeForFirestore(item);
    await setDoc(docRef, cleanItem, { merge: true });
    return true;
  } catch (error: any) {
    console.warn("Error saving history item to Firestore (cached offline):", error);
    return false;
  }
};

/**
 * Generates a real Firestore document ID under users/{uid}/history so every
 * Quiz, Summary, AI Tutor, and Homework Solver session gets a genuine Firestore ID URL.
 */
export const createFirestoreHistoryId = (uid?: string | null): string => {
  try {
    const owner = uid && uid.trim() ? uid.trim() : "guest";
    return doc(collection(db, "users", owner, "history")).id;
  } catch {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let out = "";
    for (let i = 0; i < 20; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }
};

export const getHistoryItemByIdFromFirestore = async (
  uid: string,
  historyId: string
): Promise<HistoryItem | null> => {
  if (!historyId) return null;
  const cached = getOfflineRecentHistory(uid).find((item) => item.id === historyId) || null;
  if (!uid || uid === "guest") return cached;
  try {
    const docRef = doc(db, "users", uid, "history", historyId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as HistoryItem;
      return { ...data, id: data.id || snap.id };
    }
    return cached;
  } catch (err) {
    console.warn("Firestore single history fetch failed (using local cache if present):", err);
    return cached;
  }
};

export const getHistoryFromFirestore = async (uid: string): Promise<HistoryItem[]> => {
  if (!uid || uid === "guest") return getOfflineRecentHistory(uid);
  const deletedIds = getDeletedHistoryIds(uid);
  try {
    const colRef = collection(db, "users", uid, "history");
    const snapshot = await getDocs(colRef);
    const historyList: HistoryItem[] = [];
    snapshot.forEach((d) => {
      const item = d.data() as HistoryItem;
      if (!deletedIds.has(item.id)) {
        historyList.push(item);
      }
    });
    const sorted = historyList.sort((a, b) => b.timestamp - a.timestamp);
    saveOfflineRecentHistory(sorted, uid);
    return sorted;
  } catch (err) {
    console.warn("Firestore history fetch failed (offline mode):", err);
    return getOfflineRecentHistory(uid);
  }
};

export const syncHistoryWithFirestore = async (uid: string, localItems: HistoryItem[]): Promise<HistoryItem[]> => {
  const deletedIds = getDeletedHistoryIds(uid);
  const filteredLocal = localItems.filter((item) => !deletedIds.has(item.id));

  if (!uid || uid === "guest") {
    saveOfflineRecentHistory(filteredLocal, uid);
    return filteredLocal;
  }
  try {
    const rawFirestoreItems = await getHistoryFromFirestore(uid);
    const firestoreItems = rawFirestoreItems.filter((item) => !deletedIds.has(item.id));
    const firestoreIds = new Set(firestoreItems.map((item) => item.id));

    const mergedItems = [...firestoreItems];
    const itemsToSave: Promise<any>[] = [];

    filteredLocal.forEach((localItem) => {
      if (!deletedIds.has(localItem.id) && !firestoreIds.has(localItem.id)) {
        mergedItems.push(localItem);
        itemsToSave.push(saveHistoryItemToFirestore(uid, localItem));
      }
    });

    if (itemsToSave.length > 0) {
      await Promise.all(itemsToSave);
    }

    const sorted = mergedItems.sort((a, b) => b.timestamp - a.timestamp);
    saveOfflineRecentHistory(sorted, uid);
    return sorted;
  } catch (error) {
    console.warn("History synchronization failed, falling back to local history:", error);
    saveOfflineRecentHistory(filteredLocal, uid);
    return filteredLocal;
  }
};

export const createSharedContent = async (
  type: string,
  title: string,
  content: any,
  ownerUid: string,
  customId?: string
): Promise<string> => {
  try {
    // Generate a unique, user-friendly Share ID or use customId
    const shareId = customId || (Math.random().toString(36).substring(2, 8) + Math.random().toString(36).substring(2, 8));
    const docRef = doc(db, "sharedContent", shareId);
    
    let contentType = type.toLowerCase();
    if (contentType.includes('summary')) contentType = 'summary';
    else if (contentType.includes('homework') || contentType.includes('essay')) contentType = 'homework';
    else if (contentType.includes('quiz')) contentType = 'quiz';
    else if (contentType.includes('tutor') || contentType.includes('chat')) contentType = 'tutor';
    else contentType = 'notes';

    const sharedData = {
      id: shareId,
      shareId,
      type, // keeping for backwards compatibility
      contentType, // new mapped field requested by user
      title,
      content,
      ownerUid, // keeping for backwards compatibility 
      ownerId: ownerUid, // new field requested by user
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      views: 0,
      likes: 0,
      sharesCount: 0,
      lastViewedAt: Date.now(),
      isPublic: true
    };
    
    await setDoc(docRef, sharedData);
    return shareId;
  } catch (error) {
    console.error("Error creating shared content:", error);
    throw error;
  }
};

export const getSharedContent = async (shareId: string): Promise<any | null> => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      
      // Auto-migrate in memory for backwards compatibility
      if (data.isPublic === undefined) data.isPublic = true;
      if (!data.id) data.id = shareId;
      if (!data.ownerId && data.ownerUid) data.ownerId = data.ownerUid;
      if (!data.contentType && data.type) {
        const ct = data.type.toLowerCase();
        if (ct.includes('summary')) data.contentType = 'summary';
        else if (ct.includes('homework') || ct.includes('essay')) data.contentType = 'homework';
        else if (ct.includes('quiz')) data.contentType = 'quiz';
        else if (ct.includes('tutor') || ct.includes('chat')) data.contentType = 'tutor';
        else data.contentType = 'notes';
      }

      return data;
    }
    return null;
  } catch (error) {
    console.error("Error fetching shared content:", error);
    return null;
  }
};

export interface PublicTutorSessionData {
  id: string;
  title: string;
  subtitle: string;
  messages: Array<{
    id: string;
    role: "user" | "model";
    text: string;
    images?: string[];
    timestamp: number;
  }>;
  ownerUid?: string;
  updatedAt?: number;
}

/**
 * Mirrors a completed AI Tutor session into sharedContent/{sessionId} using the
 * exact Firestore session ID so anyone can open /tutor/{sessionId} without logging in.
 */
export const savePublicTutorSession = async (
  sessionId: string,
  payload: {
    title: string;
    subtitle: string;
    messages: Array<{
      id?: string;
      role: "user" | "model";
      text: string;
      images?: string[];
      timestamp?: number;
    }>;
    ownerUid?: string;
  }
): Promise<boolean> => {
  if (!sessionId || !Array.isArray(payload.messages) || payload.messages.length === 0) {
    return false;
  }
  try {
    const docRef = doc(db, "sharedContent", sessionId);
    // Keep public payload compact and free of oversized base64 blobs (>100KB) or private user PII
    const sanitizedMessages = payload.messages.slice(-80).map((m, idx) => {
      const safeImages = Array.isArray(m.images)
        ? m.images.filter((img) => typeof img === "string" && img.length < 100000).slice(0, 3)
        : undefined;
      return {
        id: typeof m.id === "string" && m.id ? m.id : `msg-${idx}`,
        role: m.role === "user" ? "user" : "model",
        text: typeof m.text === "string" ? m.text.slice(0, 25000) : "",
        ...(safeImages && safeImages.length > 0 ? { images: safeImages } : {}),
        timestamp: typeof m.timestamp === "number" ? m.timestamp : Date.now(),
      };
    });

    const owner = payload.ownerUid || "anonymous";
    const publicDoc = sanitizeForFirestore({
      id: sessionId,
      shareId: sessionId,
      type: "Tutor Chat",
      contentType: "tutor",
      title: (payload.title || "AI Tutor Session").slice(0, 140),
      subtitle: (payload.subtitle || "AI Tutor Session").slice(0, 120),
      content: {
        messages: sanitizedMessages,
      },
      ownerUid: owner,
      ownerId: owner,
      isPublic: true,
      lastViewedAt: Date.now(),
      updatedAtMs: Date.now(),
    });

    await setDoc(
      docRef,
      {
        ...publicDoc,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn("Could not mirror public tutor session:", error);
    return false;
  }
};

/**
 * Loads a publicly shared AI Tutor chat from sharedContent/{sessionId} without requiring login.
 */
export const getPublicTutorSession = async (
  sessionId: string
): Promise<PublicTutorSessionData | null> => {
  if (!sessionId) return null;
  try {
    const docRef = doc(db, "sharedContent", sessionId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawMsgs = Array.isArray(data?.content?.messages)
      ? data.content.messages
      : Array.isArray(data?.messages)
      ? data.messages
      : Array.isArray(data?.content)
      ? data.content
      : [];

    if (!rawMsgs.length) return null;

    return {
      id: data.id || snap.id,
      title: data.title || "Shared AI Tutor Chat",
      subtitle: data.subtitle || "SJ Tutor AI Session",
      messages: rawMsgs.map((m: any, idx: number) => ({
        id: typeof m?.id === "string" && m.id ? m.id : `pub-msg-${idx}`,
        role: m?.role === "user" ? "user" : "model",
        text: typeof m?.text === "string" ? m.text : "",
        images: Array.isArray(m?.images) ? m.images : undefined,
        timestamp: typeof m?.timestamp === "number" ? m.timestamp : Date.now(),
      })),
      ownerUid: data.ownerUid || data.ownerId,
      updatedAt: typeof data.updatedAtMs === "number" ? data.updatedAtMs : Date.now(),
    };
  } catch (error) {
    console.warn("Could not load public tutor session:", error);
    return null;
  }
};

export const incrementViewCount = async (shareId: string) => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    await setDoc(docRef, {
      views: increment(1),
      lastViewedAt: Date.now()
    }, { merge: true });
  } catch (error) {
    console.warn("Failed to increment views:", error);
  }
};

export const incrementLikeCount = async (shareId: string) => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    await setDoc(docRef, {
      likes: increment(1)
    }, { merge: true });
  } catch (error) {
    console.warn("Failed to increment likes:", error);
  }
};

export const incrementShareCount = async (shareId: string) => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    await setDoc(docRef, {
      sharesCount: increment(1)
    }, { merge: true });
  } catch (error) {
    console.warn("Failed to increment shares count:", error);
  }
};

export const recordSharedContentViewer = async (shareId: string, viewerName: string, viewerUid?: string) => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    const viewerEntry = {
      name: viewerName.trim(),
      uid: viewerUid || "guest",
      viewedAt: Date.now()
    };
    await setDoc(docRef, {
      recentViewers: arrayUnion(viewerEntry),
      views: increment(1),
      lastViewedAt: Date.now()
    }, { merge: true });
  } catch (error) {
    console.warn("Failed to record shared content viewer:", error);
  }
};

export const deleteSharedContent = async (shareId: string): Promise<boolean> => {
  try {
    const docRef = doc(db, "sharedContent", shareId);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    console.error("Error deleting shared content:", error);
    return false;
  }
};

export const getUserSharedContent = async (uid: string): Promise<any[]> => {
  if (!uid || uid === "guest") return [];
  try {
    const colRef = collection(db, "sharedContent");
    const q = query(colRef, where("ownerUid", "==", uid));
    const snapshot = await getDocs(q);
    const list: any[] = [];
    snapshot.forEach((docSnap) => {
      list.push(docSnap.data());
    });
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    console.error("Error fetching user shared content:", error);
    return [];
  }
};

export const saveQuizScoreToLeaderboard = async (
  uid: string,
  displayName: string,
  photoURL: string | undefined,
  score: number
) => {
  if (!uid || uid === "guest") {
    try {
      const localLeaderboardStr = localStorage.getItem("sjtutor_local_leaderboard") || "[]";
      const localLeaderboard: LeaderboardEntry[] = JSON.parse(localLeaderboardStr);
      let guestEntry = localLeaderboard.find(item => item.uid === "guest");
      if (!guestEntry) {
        guestEntry = {
          uid: "guest",
          displayName: displayName || "Guest Learner",
          photoURL: photoURL || "",
          totalScore: 0,
          quizzesCompleted: 0,
          highestScore: 0,
          lastActive: Date.now()
        };
        localLeaderboard.push(guestEntry);
      }
      guestEntry.totalScore += score;
      guestEntry.quizzesCompleted += 1;
      guestEntry.highestScore = Math.max(guestEntry.highestScore, score);
      guestEntry.lastActive = Date.now();
      localStorage.setItem("sjtutor_local_leaderboard", JSON.stringify(localLeaderboard));
      return true;
    } catch (e) {
      console.warn("Guest leaderboard save failed:", e);
      return false;
    }
  }

  try {
    const docRef = doc(db, "quiz_leaderboard", uid);
    const docSnap = await getDoc(docRef);
    let totalScore = score;
    let quizzesCompleted = 1;
    let highestScore = score;

    if (docSnap.exists()) {
      const current = docSnap.data();
      totalScore = (current.totalScore || 0) + score;
      quizzesCompleted = (current.quizzesCompleted || 0) + 1;
      highestScore = Math.max(current.highestScore || 0, score);
    }

    const leaderboardData: LeaderboardEntry = {
      uid,
      displayName: displayName || "Anonymous Student",
      photoURL: photoURL || "",
      totalScore,
      quizzesCompleted,
      highestScore,
      lastActive: Date.now()
    };

    await setDoc(docRef, leaderboardData, { merge: true });
    return true;
  } catch (error) {
    console.error("Error saving leaderboard score:", error);
    return false;
  }
};

export const getQuizLeaderboard = async (): Promise<LeaderboardEntry[]> => {
  try {
    const colRef = collection(db, "quiz_leaderboard");
    const snapshot = await getDocs(colRef);
    const leaderboard: LeaderboardEntry[] = [];
    snapshot.forEach((d) => {
      leaderboard.push(d.data() as LeaderboardEntry);
    });

    // Also include guest entry from local storage if exists
    const localLeaderboardStr = localStorage.getItem("sjtutor_local_leaderboard") || "[]";
    const localLeaderboard: LeaderboardEntry[] = JSON.parse(localLeaderboardStr);
    const guestEntry = localLeaderboard.find(item => item.uid === "guest");
    if (guestEntry && !leaderboard.some(item => item.uid === "guest")) {
      leaderboard.push(guestEntry);
    }

    return leaderboard.sort((a, b) => b.totalScore - a.totalScore);
  } catch (error) {
    console.error("Error getting quiz leaderboard:", error);
    const localLeaderboardStr = localStorage.getItem("sjtutor_local_leaderboard") || "[]";
    return JSON.parse(localLeaderboardStr);
  }
};

export const deleteHistoryItemFromFirestore = async (uid: string, itemId: string): Promise<boolean> => {
  // Always record in tombstone cache to prevent revival during sync or reload
  recordDeletedHistoryId(uid, itemId);

  // Clean from offline recent history
  try {
    const currentCached = getOfflineRecentHistory(uid);
    const updatedOffline = currentCached.filter((i) => i.id !== itemId);
    saveOfflineRecentHistory(updatedOffline, uid);

    // Clean from user-specific local storage
    const specificKey = uid && uid !== "guest" ? `history_${uid}` : "history_guest";
    const userSpecificRaw = localStorage.getItem(specificKey);
    if (userSpecificRaw) {
      const parsed = JSON.parse(userSpecificRaw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((i: any) => i.id !== itemId);
        localStorage.setItem(specificKey, JSON.stringify(filtered));
      }
    }

    // Clean active tutor chat state if this item was the active session
    const activeChatRaw = localStorage.getItem('sjtutor_active_chat_state');
    if (activeChatRaw) {
      const parsed = JSON.parse(activeChatRaw);
      if (parsed?.sessionId === itemId) {
        localStorage.removeItem('sjtutor_active_chat_state');
      }
    }
  } catch (e) {
    console.warn("Error cleaning local caches on delete:", e);
  }

  if (!uid || uid === "guest") return true;
  try {
    const docRef = doc(db, "users", uid, "history", itemId);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    console.warn("Error deleting history item from Firestore:", error);
    return false;
  }
};

export const saveNotesToFirestore = async (uid: string, notes: any[]) => {
  if (!uid || uid === "guest") return false;
  try {
    const docRef = doc(db, "users", uid, "notes", "all_notes");
    const cleanNotes = sanitizeForFirestore(notes || []);
    await setDoc(docRef, { notes: cleanNotes, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (error: any) {
    console.error("Error saving notes to Firestore:", error);
    return false;
  }
};

export const getNotesFromFirestore = async (uid: string): Promise<any[]> => {
  if (!uid || uid === "guest") return [];
  try {
    const docRef = doc(db, "users", uid, "notes", "all_notes");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      return data.notes || [];
    }
    return [];
  } catch (error: any) {
    console.error("Error getting notes from Firestore:", error);
    return [];
  }
};

export const saveNoteFoldersToFirestore = async (uid: string, folders: any[]) => {
  if (!uid || uid === "guest") return false;
  try {
    const docRef = doc(db, "users", uid, "notes", "folders");
    const cleanFolders = sanitizeForFirestore(folders || []);
    await setDoc(docRef, { folders: cleanFolders, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (error: any) {
    console.error("Error saving note folders to Firestore:", error);
    return false;
  }
};

export const getNoteFoldersFromFirestore = async (uid: string): Promise<any[]> => {
  if (!uid || uid === "guest") return [];
  try {
    const docRef = doc(db, "users", uid, "notes", "folders");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      return data.folders || [];
    }
    return [];
  } catch (error: any) {
    console.error("Error getting note folders from Firestore:", error);
    return [];
  }
};

export const saveRemindersToFirestore = async (uid: string, reminders: any[]) => {
  if (!uid || uid === "guest") return false;
  try {
    const docRef = doc(db, "users", uid, "notes", "schedules");
    const cleanReminders = sanitizeForFirestore(reminders || []);
    await setDoc(docRef, { reminders: cleanReminders, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (error: any) {
    console.error("Error saving reminders to Firestore:", error);
    return false;
  }
};

export const getRemindersFromFirestore = async (uid: string): Promise<any[]> => {
  if (!uid || uid === "guest") return [];
  try {
    const docRef = doc(db, "users", uid, "notes", "schedules");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      return Array.isArray(data.reminders) ? data.reminders : [];
    }
    return [];
  } catch (error: any) {
    console.error("Error getting reminders from Firestore:", error);
    return [];
  }
};

// Helper to clean undefined properties before passing objects to Firestore
export const removeUndefinedFields = <T>(obj: T): T => {
  if (obj === null || obj === undefined || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map((item) => removeUndefinedFields(item)) as unknown as T;
  const clean: any = {};
  Object.keys(obj).forEach((key) => {
    const val = (obj as any)[key];
    if (val !== undefined) {
      clean[key] = removeUndefinedFields(val);
    }
  });
  return clean as T;
};

// =====================================
// GROUPS FIRESTORE UTILITIES
// =====================================
// STUDY GROUPS UTILITIES & SLUG ROUTING
// =====================================

export const formatGroupSlug = (name: string): string => {
  const cleaned = (name || '')
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'study_group';
};

export const getGroupBySlugOrId = async (slugOrId: string): Promise<StudyGroup | null> => {
  if (!slugOrId) return null;
  const raw = slugOrId.trim();
  const lower = raw.toLowerCase();
  const underscoreSlug = lower.replace(/-/g, '_');
  const hyphenSlug = lower.replace(/_/g, '-');

  try {
    // 1. Direct document ID lookup
    const directSnap = await getDoc(doc(db, "groups", raw));
    if (directSnap.exists()) {
      return directSnap.data() as StudyGroup;
    }

    // 2. Query by slug
    const groupsRef = collection(db, "groups");
    const slugQuery = query(groupsRef, where("slug", "==", underscoreSlug));
    const slugSnap = await getDocs(slugQuery);
    if (!slugSnap.empty) {
      return slugSnap.docs[0].data() as StudyGroup;
    }

    if (hyphenSlug !== underscoreSlug) {
      const hyphenQuery = query(groupsRef, where("slug", "==", hyphenSlug));
      const hyphenSnap = await getDocs(hyphenQuery);
      if (!hyphenSnap.empty) {
        return hyphenSnap.docs[0].data() as StudyGroup;
      }
    }

    // 3. Query by inviteCode
    const inviteQuery = query(groupsRef, where("inviteCode", "==", raw.toUpperCase()));
    const inviteSnap = await getDocs(inviteQuery);
    if (!inviteSnap.empty) {
      return inviteSnap.docs[0].data() as StudyGroup;
    }

    // 4. Query by exact name or slugified name match across all groups
    const allGroupsSnap = await getDocs(groupsRef);
    for (const d of allGroupsSnap.docs) {
      const g = d.data() as StudyGroup;
      if (g.slug === lower || g.slug === underscoreSlug || g.slug === hyphenSlug) {
        return g;
      }
      if (formatGroupSlug(g.name) === underscoreSlug) {
        return g;
      }
      if ((g.name || '').toLowerCase() === lower) {
        return g;
      }
    }

    return null;
  } catch (error) {
    console.warn("Error getting group by slug or ID:", error);
    return null;
  }
};

export const createGroupInFirestore = async (group: StudyGroup): Promise<boolean> => {
  try {
    const slug = group.slug || formatGroupSlug(group.name);
    const cleanGroup = removeUndefinedFields({
      ...group,
      slug,
    });
    const docRef = doc(db, "groups", cleanGroup.id);
    await setDoc(docRef, cleanGroup);
    return true;
  } catch (error) {
    console.error("Error creating group in Firestore:", error);
    return false;
  }
};

export const subscribeToAllGroups = (callback: (groups: StudyGroup[]) => void): (() => void) => {
  let active = true;
  let currentUnsub: (() => void) | null = null;

  try {
    const colRef = collection(db, "groups");
    const q = query(colRef, orderBy("updatedAt", "desc"), limit(100));
    currentUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const groups: StudyGroup[] = [];
        snapshot.forEach((d) => {
          groups.push(d.data() as StudyGroup);
        });
        callback(groups);
      },
      (err) => {
        console.warn("Firestore group subscription query error, using fallback:", err);
        if (!active) return;
        if (currentUnsub) {
          currentUnsub();
          currentUnsub = null;
        }
        currentUnsub = onSnapshot(
          query(colRef, limit(100)),
          (snap) => {
            if (!active) return;
            const groups: StudyGroup[] = [];
            snap.forEach((d) => groups.push(d.data() as StudyGroup));
            groups.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            callback(groups);
          },
          (fallbackErr) => {
            console.warn("Fallback group subscription notice:", fallbackErr);
          }
        );
      }
    );
  } catch (err) {
    console.warn("Error setting up group subscription:", err);
  }

  return () => {
    active = false;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
  };
};

export const subscribeToGroupMessages = (groupId: string, callback: (messages: GroupMessage[]) => void): (() => void) => {
  if (!groupId) return () => {};
  let active = true;
  let currentUnsub: (() => void) | null = null;

  try {
    const messagesRef = collection(db, "groups", groupId, "messages");
    const q = query(messagesRef, orderBy("timestamp", "asc"), limit(200));
    currentUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const messages: GroupMessage[] = [];
        snapshot.forEach((d) => {
          messages.push(d.data() as GroupMessage);
        });
        callback(messages);
      },
      (err) => {
        console.warn("Firestore message subscription query error, using fallback listener:", err);
        if (!active) return;
        if (currentUnsub) {
          currentUnsub();
          currentUnsub = null;
        }
        currentUnsub = onSnapshot(
          query(messagesRef, limit(200)),
          (snap) => {
            if (!active) return;
            const msgs: GroupMessage[] = [];
            snap.forEach((d) => msgs.push(d.data() as GroupMessage));
            msgs.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
            callback(msgs);
          },
          (fallbackErr) => {
            console.warn("Fallback message subscription notice:", fallbackErr);
          }
        );
      }
    );
  } catch (err) {
    console.warn("Error subscribing to group messages:", err);
  }

  return () => {
    active = false;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
  };
};

export const sendGroupMessageInFirestore = async (groupId: string, message: GroupMessage): Promise<boolean> => {
  try {
    const cleanMessage = removeUndefinedFields(message);
    const messageDocRef = doc(db, "groups", groupId, "messages", cleanMessage.id);
    await setDoc(messageDocRef, cleanMessage);

    // Update group's lastMessage, updatedAt, and sender's lastActive
    const groupDocRef = doc(db, "groups", groupId);
    const updatePayload: Record<string, any> = {
      updatedAt: cleanMessage.timestamp || Date.now(),
      lastMessage: removeUndefinedFields({
        text: cleanMessage.text || '',
        senderName: cleanMessage.senderName || 'Member',
        timestamp: cleanMessage.timestamp || Date.now(),
      }),
    };

    if (cleanMessage.senderId && !cleanMessage.isAi) {
      updatePayload[`members.${cleanMessage.senderId}.lastActive`] = cleanMessage.timestamp || Date.now();
    }

    await updateDoc(groupDocRef, updatePayload);
    return true;
  } catch (error) {
    console.error("Error sending group message to Firestore:", error);
    return false;
  }
};

export const updateMemberLastActiveInFirestore = async (groupId: string, memberUid: string): Promise<boolean> => {
  if (!groupId || !memberUid || memberUid === 'guest') return false;
  try {
    const groupDocRef = doc(db, "groups", groupId);
    await updateDoc(groupDocRef, {
      [`members.${memberUid}.lastActive`]: Date.now(),
    });
    return true;
  } catch (error) {
    console.warn("Error updating member last active in Firestore:", error);
    return false;
  }
};

export const joinGroupInFirestore = async (groupId: string, member: GroupMember): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const updatedMembers = {
      ...(groupData.members || {}),
      [member.uid]: member,
    };

    await updateDoc(groupDocRef, {
      members: updatedMembers,
      memberCount: Object.keys(updatedMembers).length,
      updatedAt: Date.now(),
    });
    return true;
  } catch (error) {
    console.error("Error joining group in Firestore:", error);
    return false;
  }
};

export const leaveGroupInFirestore = async (groupId: string, userUid: string): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;

    // Owner cannot leave the group; owner must delete the group instead
    if (groupData.createdBy === userUid) {
      console.warn("Group owner cannot leave the group. Owner must delete the group instead.");
      return false;
    }

    const members = { ...(groupData.members || {}) };

    // Find and delete all keys matching userUid or member.uid
    Object.keys(members).forEach((key) => {
      if (key === userUid || members[key]?.uid === userUid) {
        delete members[key];
      }
    });

    const newMemberCount = Object.keys(members).length;

    await updateDoc(groupDocRef, {
      members: members,
      memberCount: newMemberCount,
      updatedAt: Date.now(),
    });
    return true;
  } catch (error) {
    console.error("Error leaving group in Firestore:", error);
    return false;
  }
};

export const toggleGroupMessageReactionInFirestore = async (
  groupId: string,
  messageId: string,
  emoji: string,
  userUid: string
): Promise<boolean> => {
  try {
    const messageRef = doc(db, "groups", groupId, "messages", messageId);
    const msgSnap = await getDoc(messageRef);
    if (!msgSnap.exists()) return false;

    const msgData = msgSnap.data() as GroupMessage;
    const reactions = msgData.reactions || {};
    const currentUsers = reactions[emoji] || [];

    let newUsers: string[];
    if (currentUsers.includes(userUid)) {
      newUsers = currentUsers.filter((u) => u !== userUid);
    } else {
      newUsers = [...currentUsers, userUid];
    }

    const newReactions = { ...reactions };
    if (newUsers.length === 0) {
      delete newReactions[emoji];
    } else {
      newReactions[emoji] = newUsers;
    }

    await updateDoc(messageRef, { reactions: newReactions });
    return true;
  } catch (error) {
    console.error("Error toggling message reaction in Firestore:", error);
    return false;
  }
};

export const voteGroupPollInFirestore = async (
  groupId: string,
  messageId: string,
  optionId: string,
  userUid: string
): Promise<boolean> => {
  try {
    const messageRef = doc(db, "groups", groupId, "messages", messageId);
    const msgSnap = await getDoc(messageRef);
    if (!msgSnap.exists()) return false;

    const msgData = msgSnap.data() as GroupMessage;
    if (!msgData.pollData) return false;

    const poll = { ...msgData.pollData };
    poll.options = poll.options.map((opt) => {
      if (opt.id === optionId) {
        const hasVoted = opt.votes.includes(userUid);
        return {
          ...opt,
          votes: hasVoted ? opt.votes.filter((u) => u !== userUid) : [...opt.votes, userUid],
        };
      } else if (!poll.allowMultiple) {
        // Remove vote from other options if single-choice
        return {
          ...opt,
          votes: opt.votes.filter((u) => u !== userUid),
        };
      }
      return opt;
    });

    await updateDoc(messageRef, { pollData: poll });
    return true;
  } catch (error) {
    console.error("Error voting in group poll:", error);
    return false;
  }
};

export const updateGroupInFirestore = async (groupId: string, updates: Partial<StudyGroup>): Promise<boolean> => {
  try {
    const cleanUpdates = removeUndefinedFields({
      ...updates,
      updatedAt: Date.now()
    });
    const groupDocRef = doc(db, "groups", groupId);
    await updateDoc(groupDocRef, cleanUpdates);
    return true;
  } catch (error) {
    console.error("Error updating group in Firestore:", error);
    return false;
  }
};

export const requestJoinGroupInFirestore = async (
  groupId: string,
  userReq: { uid: string; displayName: string; photoURL?: string }
): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const currentRequests = groupData.joinRequests || {};

    const newRequests = removeUndefinedFields({
      ...currentRequests,
      [userReq.uid]: {
        uid: userReq.uid,
        displayName: userReq.displayName,
        photoURL: userReq.photoURL || '',
        requestedAt: Date.now()
      }
    });

    await setDoc(
      groupDocRef,
      {
        joinRequests: newRequests,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Error requesting join group in Firestore:", error);
    return false;
  }
};

export const handleJoinRequestInFirestore = async (
  groupId: string,
  applicantUid: string,
  approve: boolean,
  applicantInfo?: GroupMember
): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const currentRequests = { ...(groupData.joinRequests || {}) };
    delete currentRequests[applicantUid];

    const updates: any = {
      joinRequests: removeUndefinedFields(currentRequests),
      updatedAt: Date.now()
    };

    if (approve && applicantInfo) {
      const cleanApplicant = removeUndefinedFields({
        ...applicantInfo,
        photoURL: applicantInfo.photoURL || "",
        joinedAt: applicantInfo.joinedAt || Date.now(),
      });
      const updatedMembers = removeUndefinedFields({
        ...(groupData.members || {}),
        [applicantInfo.uid]: cleanApplicant
      });
      updates.members = updatedMembers;
      updates.memberCount = Object.keys(updatedMembers).length;
    }

    await setDoc(groupDocRef, updates, { merge: true });
    return true;
  } catch (error) {
    console.error("Error handling join request in Firestore:", error);
    return false;
  }
};

export const inviteUserToGroupInFirestore = async (
  groupId: string,
  targetUser: { uid: string; displayName: string; photoURL?: string },
  inviterUid: string,
  addDirectlyAsFriend = false
): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const now = Date.now();

    if (addDirectlyAsFriend) {
      const updatedMembers = removeUndefinedFields({
        ...(groupData.members || {}),
        [targetUser.uid]: {
          uid: targetUser.uid,
          displayName: targetUser.displayName || "Student",
          photoURL: targetUser.photoURL || "",
          role: "member",
          joinedAt: now,
          lastActive: now,
          canMessage: true,
        },
      });
      const updatedInvited = { ...(groupData.invitedMembers || {}) };
      delete updatedInvited[targetUser.uid];
      await setDoc(
        groupDocRef,
        {
          members: updatedMembers,
          invitedMembers: removeUndefinedFields(updatedInvited),
          memberCount: Object.keys(updatedMembers).length,
          updatedAt: now,
        },
        { merge: true }
      );
      return true;
    }

    const updatedInvited = removeUndefinedFields({
      ...(groupData.invitedMembers || {}),
      [targetUser.uid]: {
        uid: targetUser.uid,
        displayName: targetUser.displayName || "Student",
        photoURL: targetUser.photoURL || "",
        invitedAt: now,
        invitedBy: inviterUid,
        isFriend: false,
      },
    });

    await setDoc(
      groupDocRef,
      {
        invitedMembers: updatedInvited,
        updatedAt: now,
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Error inviting user to group in Firestore:", error);
    return false;
  }
};

export const acceptGroupInvitationInFirestore = async (
  groupId: string,
  member: GroupMember
): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const currentInvited = { ...(groupData.invitedMembers || {}) };
    delete currentInvited[member.uid];

    const cleanMember = removeUndefinedFields({
      ...member,
      photoURL: member.photoURL || "",
      joinedAt: member.joinedAt || Date.now(),
    });

    const currentMembers = removeUndefinedFields({
      ...(groupData.members || {}),
      [member.uid]: cleanMember
    });

    await setDoc(
      groupDocRef,
      {
        members: currentMembers,
        invitedMembers: removeUndefinedFields(currentInvited),
        memberCount: Object.keys(currentMembers).length,
        updatedAt: Date.now()
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.error("Error accepting group invitation in Firestore:", error);
    return false;
  }
};

export const declineGroupInvitationInFirestore = async (
  groupId: string,
  userUid: string
): Promise<boolean> => {
  try {
    const groupDocRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupDocRef);
    if (!groupSnap.exists()) return false;

    const groupData = groupSnap.data() as StudyGroup;
    const currentInvited = { ...(groupData.invitedMembers || {}) };
    delete currentInvited[userUid];

    const currentMembers = { ...(groupData.members || {}) };
    let memberRemoved = false;
    if (currentMembers[userUid]) {
      delete currentMembers[userUid];
      memberRemoved = true;
    }

    const updates: any = {
      invitedMembers: currentInvited,
      updatedAt: Date.now()
    };
    if (memberRemoved) {
      updates.members = currentMembers;
      updates.memberCount = Object.keys(currentMembers).length;
    }

    await updateDoc(groupDocRef, updates);
    return true;
  } catch (error) {
    console.error("Error declining group invitation in Firestore:", error);
    return false;
  }
};

export const deleteGroupInFirestore = async (groupId: string): Promise<boolean> => {
  try {
    const messagesRef = collection(db, "groups", groupId, "messages");
    const msgsSnap = await getDocs(messagesRef);
    const batch = writeBatch(db);
    msgsSnap.forEach((msgDoc) => {
      batch.delete(msgDoc.ref);
    });
    const groupRef = doc(db, "groups", groupId);
    batch.delete(groupRef);
    await batch.commit();
    return true;
  } catch (error) {
    console.warn("Batch group delete failed, trying doc delete fallback:", error);
    try {
      const groupRef = doc(db, "groups", groupId);
      await deleteDoc(groupRef);
      return true;
    } catch (err) {
      console.error("Error deleting group from Firestore:", err);
      return false;
    }
  }
};

export const deleteGroupMessageInFirestore = async (groupId: string, messageId: string): Promise<boolean> => {
  try {
    const msgRef = doc(db, "groups", groupId, "messages", messageId);
    await deleteDoc(msgRef);
    return true;
  } catch (error) {
    console.error("Error deleting group message in Firestore:", error);
    return false;
  }
};

export const updateGroupMemberRoleInFirestore = async (
  groupId: string,
  targetUid: string,
  newRole: 'admin' | 'member'
): Promise<boolean> => {
  try {
    const groupRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupRef);
    if (!groupSnap.exists()) return false;
    const groupData = groupSnap.data() as StudyGroup;
    const members = { ...(groupData.members || {}) };
    if (members[targetUid]) {
      members[targetUid] = { ...members[targetUid], role: newRole };
      await updateDoc(groupRef, { members, updatedAt: Date.now() });
      return true;
    }
    return false;
  } catch (error) {
    console.error("Error updating group member role in Firestore:", error);
    return false;
  }
};

export const updateGroupMemberMessagingInFirestore = async (
  groupId: string,
  targetUid: string,
  canMessage: boolean
): Promise<boolean> => {
  try {
    const groupRef = doc(db, "groups", groupId);
    const groupSnap = await getDoc(groupRef);
    if (!groupSnap.exists()) return false;
    const groupData = groupSnap.data() as StudyGroup;
    const members = { ...(groupData.members || {}) };
    if (members[targetUid]) {
      members[targetUid] = { ...members[targetUid], canMessage };
      await updateDoc(groupRef, { members, updatedAt: Date.now() });
      return true;
    }
    return false;
  } catch (error) {
    console.error("Error updating group member messaging in Firestore:", error);
    return false;
  }
};

// =====================================
// FRIENDSHIPS & DIRECT CHAT UTILITIES
// =====================================

export const getFriendshipId = (uid1: string, uid2: string): string => {
  const sorted = [uid1, uid2].sort();
  return `friendship_${sorted[0]}_${sorted[1]}`;
};

export const getDirectChatId = (uid1: string, uid2: string): string => {
  const sorted = [uid1, uid2].sort();
  return `chat_${sorted[0]}_${sorted[1]}`;
};

export const searchUsersInFirestore = async (searchTerm: string, currentUid: string): Promise<any[]> => {
  if (!currentUid) return [];
  try {
    const colRef = collection(db, "users");
    const snapshot = await getDocs(colRef);
    const userMap = new Map<string, any>();
    const term = searchTerm.trim().toLowerCase();

    const upsertUserRecord = (uid: string, uData: any) => {
      if (!uid || uid === currentUid) return;
      const displayName =
        uData.displayName || uData.name || (uData.email ? String(uData.email).split("@")[0] : "Student");
      const email = String(uData.email || "").trim().toLowerCase();
      const sjTutorId = String(uData.sjTutorId || "").trim();
      const registrationNumber = String(uData.registrationNumber || sjTutorId || "").trim();
      const username = String(uData.username || "").trim();
      const institution = String(uData.institution || "").trim();

      const existing = userMap.get(uid);
      if (existing) {
        if (!existing.email && email) existing.email = email;
        if (!existing.sjTutorId && sjTutorId) existing.sjTutorId = sjTutorId;
        if (!existing.registrationNumber && registrationNumber) existing.registrationNumber = registrationNumber;
        if ((!existing.displayName || existing.displayName === "Student") && displayName) existing.displayName = displayName;
        if (!existing.photoURL && uData.photoURL) existing.photoURL = uData.photoURL;
        return;
      }

      userMap.set(uid, {
        uid,
        displayName,
        email,
        photoURL: uData.photoURL || "",
        sjTutorId,
        registrationNumber,
        username,
        institution,
        grade: uData.grade || uData.classGrade || "",
      });
    };

    snapshot.forEach((docSnap) => {
      upsertUserRecord(docSnap.id, docSnap.data() || {});
    });

    // If user typed a specific email, run direct targeted queries (lowercase & raw) for immediate visibility
    if (term && term.includes("@")) {
      const rawEmail = searchTerm.trim();
      const emailVariants = rawEmail !== term ? [term, rawEmail] : [term];
      for (const candidateEmail of emailVariants) {
        try {
          const emailSnap = await getDocs(query(colRef, where("email", "==", candidateEmail), limit(5)));
          emailSnap.forEach((docSnap) => upsertUserRecord(docSnap.id, docSnap.data() || {}));
        } catch {
          // ignore optional targeted fallback
        }
      }
    }

    // Also merge any accounts listed in sj_tutor_ids that might be missing from users collection
    try {
      const sjSnap = await getDocs(collection(db, "sj_tutor_ids"));
      sjSnap.forEach((docSnap) => {
        const sData = docSnap.data() || {};
        const uid = String(sData.userId || sData.uid || "").trim();
        if (!uid || uid === currentUid) return;
        const sjId = String(sData.sjTutorId || docSnap.id).trim();
        upsertUserRecord(uid, {
          ...sData,
          sjTutorId: sjId,
          registrationNumber: sData.registrationNumber || sjId,
        });
      });
    } catch {
      // ignore optional fallback
    }

    // Also merge any accounts listed in linked_identities as a final discovery fallback
    try {
      const linkedSnap = await getDocs(collection(db, "linked_identities"));
      linkedSnap.forEach((docSnap) => {
        const lData = docSnap.data() || {};
        const uid = String(lData.uid || lData.userId || "").trim();
        if (!uid || uid === currentUid) return;
        upsertUserRecord(uid, {
          ...lData,
          sjTutorId: lData.sjTutorId || "",
          registrationNumber: lData.sjTutorId || "",
        });
      });
    } catch {
      // ignore optional fallback
    }

    // Deduplicate entries sharing the same email: prefer canonical Firebase UID (non-sjta_ prefix)
    const byEmail = new Map<string, any>();
    const dedupedList: any[] = [];
    userMap.forEach((u) => {
      if (!u.email) {
        dedupedList.push(u);
        return;
      }
      const prev = byEmail.get(u.email);
      if (!prev) {
        byEmail.set(u.email, u);
        return;
      }
      const prevIsLegacy = prev.uid.startsWith("sjta_") || prev.uid.startsWith("sadanand_uid");
      const currIsLegacy = u.uid.startsWith("sjta_") || u.uid.startsWith("sadanand_uid");
      if (prevIsLegacy && !currIsLegacy) {
        byEmail.set(u.email, {
          ...u,
          sjTutorId: u.sjTutorId || prev.sjTutorId,
          registrationNumber: u.registrationNumber || prev.registrationNumber,
        });
      } else {
        byEmail.set(u.email, {
          ...prev,
          sjTutorId: prev.sjTutorId || u.sjTutorId,
          registrationNumber: prev.registrationNumber || u.registrationNumber,
        });
      }
    });
    byEmail.forEach((u) => dedupedList.push(u));

    const results: any[] = [];
    dedupedList.forEach((u) => {
      const isMatch =
        !term ||
        u.displayName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        u.sjTutorId.toLowerCase().includes(term) ||
        u.registrationNumber.toLowerCase().includes(term) ||
        u.username.toLowerCase().includes(term) ||
        u.institution.toLowerCase().includes(term) ||
        u.uid.toLowerCase().includes(term);

      if (isMatch) {
        results.push(u);
      }
    });

    results.sort((a, b) => (a.displayName || "").localeCompare(b.displayName || ""));
    return results;
  } catch (error) {
    console.error("Error searching users in Firestore:", error);
    return [];
  }
};

export const sendFriendRequestInFirestore = async (
  currentUid: string,
  currentUserProfile: Partial<UserProfile>,
  targetUser: { uid: string; displayName: string; photoURL?: string; email?: string; registrationNumber?: string; sjTutorId?: string }
): Promise<boolean> => {
  if (!currentUid || !targetUser?.uid || currentUid === targetUser.uid) return false;
  try {
    const friendshipId = getFriendshipId(currentUid, targetUser.uid);
    const friendshipRef = doc(db, "friendships", friendshipId);
    const existingSnap = await getDoc(friendshipRef);

    const senderEmail = (currentUserProfile.email || auth.currentUser?.email || "").trim().toLowerCase();
    const senderReg = currentUserProfile.registrationNumber || (currentUserProfile as any).sjTutorId || "";
    const targetReg = targetUser.registrationNumber || targetUser.sjTutorId || "";

    const senderDetails = {
      uid: currentUid,
      displayName: currentUserProfile.displayName || "Student",
      photoURL: currentUserProfile.photoURL || "",
      email: senderEmail,
      registrationNumber: senderReg,
      institution: currentUserProfile.institution || "",
      grade: currentUserProfile.grade || "",
    };
    const targetDetails = {
      uid: targetUser.uid,
      displayName: targetUser.displayName || "Student",
      photoURL: targetUser.photoURL || "",
      email: (targetUser.email || "").trim().toLowerCase(),
      registrationNumber: targetReg,
    };

    if (existingSnap.exists()) {
      const existing = existingSnap.data() as Friendship;
      if (existing.status === "accepted") {
        // Already accepted — never downgrade back to pending
        return true;
      }
      if (existing.status === "pending" && existing.requestedBy && existing.requestedBy !== currentUid) {
        // Mutual request: the other user already sent a request to us -> auto-accept!
        await setDoc(
          friendshipRef,
          removeUndefinedFields({
            status: "accepted",
            updatedAt: Date.now(),
            userDetails: {
              ...(existing.userDetails || {}),
              [currentUid]: senderDetails,
              [targetUser.uid]: { ...(existing.userDetails?.[targetUser.uid] || {}), ...targetDetails },
            },
          }),
          { merge: true }
        );
        await getOrCreateDirectChatInFirestore(currentUid, senderDetails, targetDetails);
        return true;
      }
    }

    const friendshipData: Friendship = {
      id: friendshipId,
      users: [currentUid, targetUser.uid],
      status: "pending",
      requestedBy: currentUid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      userDetails: {
        [currentUid]: senderDetails,
        [targetUser.uid]: targetDetails,
      },
    };

    const cleanData = removeUndefinedFields(friendshipData);
    await setDoc(friendshipRef, cleanData, { merge: true });
    return true;
  } catch (error) {
    console.error("Error sending friend request:", error);
    return false;
  }
};

export const acceptFriendRequestInFirestore = async (friendshipId: string, currentUid: string): Promise<boolean> => {
  try {
    const friendshipRef = doc(db, "friendships", friendshipId);
    const snap = await getDoc(friendshipRef);
    if (!snap.exists()) return false;

    const friendship = snap.data() as Friendship;
    await updateDoc(friendshipRef, {
      status: "accepted",
      updatedAt: Date.now(),
    });

    // Also initialize the DirectChat room immediately
    const otherUid = friendship.users.find((u) => u !== currentUid);
    if (otherUid && friendship.userDetails) {
      const userA = friendship.userDetails[currentUid];
      const userB = friendship.userDetails[otherUid];
      if (userA && userB) {
        await getOrCreateDirectChatInFirestore(currentUid, userA, userB);
      }
    }
    return true;
  } catch (error) {
    console.error("Error accepting friend request:", error);
    return false;
  }
};

export const declineOrRemoveFriendInFirestore = async (friendshipId: string): Promise<boolean> => {
  try {
    const friendshipRef = doc(db, "friendships", friendshipId);
    await deleteDoc(friendshipRef);

    // Derive and delete the associated direct chat between the two users
    const chatId = friendshipId.replace(/^friendship_/, "chat_");
    if (chatId !== friendshipId) {
      await deleteDirectChatEntirelyInFirestore(chatId);
    }
    return true;
  } catch (error) {
    console.error("Error removing friend request:", error);
    return false;
  }
};

export const subscribeToUserFriendships = (
  currentUid: string,
  callback: (friendships: Friendship[]) => void
): (() => void) => {
  if (!currentUid) return () => {};
  let active = true;
  let currentUnsub: (() => void) | null = null;

  const colRef = collection(db, "friendships");

  const attachFallback = () => {
    if (!active) return;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
    currentUnsub = onSnapshot(
      query(colRef, limit(200)),
      (snap) => {
        if (!active) return;
        const friendships: Friendship[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Friendship;
          if (Array.isArray(data?.users) && data.users.includes(currentUid)) {
            friendships.push({ ...data, id: data.id || docSnap.id });
          }
        });
        friendships.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        callback(friendships);
      },
      (fallbackErr) => {
        console.warn("Friendships fallback subscription notice:", fallbackErr?.message || fallbackErr);
      }
    );
  };

  try {
    const q = query(colRef, where("users", "array-contains", currentUid), limit(200));
    currentUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const friendships: Friendship[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Friendship;
          friendships.push({ ...data, id: data.id || docSnap.id });
        });
        friendships.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
        callback(friendships);
      },
      (err) => {
        console.warn("Friendships subscription query notice, switching to fallback:", err?.message || err);
        attachFallback();
      }
    );
  } catch (err) {
    console.warn("Error setting up friendships subscription:", err);
    attachFallback();
  }

  return () => {
    active = false;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
  };
};

export const getOrCreateDirectChatInFirestore = async (
  currentUid: string,
  currentUserDetails: { uid: string; displayName: string; photoURL?: string },
  targetUserDetails: { uid: string; displayName: string; photoURL?: string }
): Promise<string> => {
  const chatId = getDirectChatId(currentUid, targetUserDetails.uid);
  try {
    const chatRef = doc(db, "direct_chats", chatId);
    const snap = await getDoc(chatRef);

    const participantDetails = {
      [currentUid]: {
        uid: currentUid,
        displayName: currentUserDetails.displayName || "Student",
        photoURL: currentUserDetails.photoURL || "",
        lastActive: Date.now(),
      },
      [targetUserDetails.uid]: {
        uid: targetUserDetails.uid,
        displayName: targetUserDetails.displayName || "Friend",
        photoURL: targetUserDetails.photoURL || "",
        lastActive: Date.now(),
      },
    };

    if (!snap.exists()) {
      const newChat: DirectChat = {
        id: chatId,
        participants: [currentUid, targetUserDetails.uid],
        participantDetails,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        unreadCount: { [currentUid]: 0, [targetUserDetails.uid]: 0 },
      };
      await setDoc(chatRef, removeUndefinedFields(newChat));
    } else {
      await updateDoc(chatRef, {
        participantDetails: removeUndefinedFields(participantDetails),
        updatedAt: Date.now(),
      });
    }
    return chatId;
  } catch (error) {
    console.error("Error creating/getting direct chat in Firestore:", error);
    return chatId;
  }
};

export const subscribeToUserDirectChats = (
  currentUid: string,
  callback: (chats: DirectChat[]) => void
): (() => void) => {
  if (!currentUid) return () => {};
  let active = true;
  let currentUnsub: (() => void) | null = null;
  const colRef = collection(db, "direct_chats");

  const attachFallback = () => {
    if (!active) return;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
    currentUnsub = onSnapshot(
      query(colRef, limit(100)),
      (snap) => {
        if (!active) return;
        const chats: DirectChat[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as DirectChat;
          if (Array.isArray(data?.participants) && data.participants.includes(currentUid)) {
            chats.push({ ...data, id: data.id || docSnap.id });
          }
        });
        chats.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        callback(chats);
      },
      (fallbackErr) => {
        console.warn("Direct chats fallback subscription notice:", fallbackErr?.message || fallbackErr);
      }
    );
  };

  try {
    const q = query(colRef, where("participants", "array-contains", currentUid), limit(100));
    currentUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const chats: DirectChat[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as DirectChat;
          chats.push({ ...data, id: data.id || docSnap.id });
        });
        chats.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        callback(chats);
      },
      (err) => {
        console.warn("Direct chats subscription query notice, switching to fallback:", err?.message || err);
        attachFallback();
      }
    );
  } catch (err) {
    console.warn("Error setting up direct chats subscription:", err);
    attachFallback();
  }

  return () => {
    active = false;
    if (currentUnsub) {
      currentUnsub();
      currentUnsub = null;
    }
  };
};

export const subscribeToDirectMessages = (
  chatId: string,
  callback: (messages: DirectMessage[]) => void
): (() => void) => {
  if (!chatId) return () => {};
  try {
    const messagesRef = collection(db, "direct_chats", chatId, "messages");
    const q = query(messagesRef, orderBy("timestamp", "asc"), limit(200));
    return onSnapshot(
      q,
      (snapshot) => {
        const messages: DirectMessage[] = [];
        snapshot.forEach((d) => {
          messages.push(d.data() as DirectMessage);
        });
        callback(messages);
      },
      (err) => {
        console.warn("Direct messages subscription notice:", err?.message || err);
      }
    );
  } catch (err) {
    console.warn("Error subscribing to direct messages:", err);
    return () => {};
  }
};

export const sendDirectMessageInFirestore = async (
  chatId: string,
  message: DirectMessage,
  recipientUid: string
): Promise<boolean> => {
  try {
    const cleanMsg = removeUndefinedFields(message);
    const msgRef = doc(db, "direct_chats", chatId, "messages", cleanMsg.id);
    await setDoc(msgRef, cleanMsg);

    // Update parent DirectChat document's lastMessage and increment unread for recipient
    const chatRef = doc(db, "direct_chats", chatId);
    const chatSnap = await getDoc(chatRef);
    let currentUnread = 0;

    if (chatSnap.exists()) {
      const chatData = chatSnap.data() as DirectChat;
      currentUnread = chatData.unreadCount?.[recipientUid] || 0;
    }

    await updateDoc(chatRef, {
      updatedAt: cleanMsg.timestamp || Date.now(),
      lastMessage: removeUndefinedFields({
        text: cleanMsg.text || (cleanMsg.type === 'voice' ? '🎤 Voice Note' : cleanMsg.type === 'image' ? '📷 Image' : 'Message'),
        senderId: cleanMsg.senderId,
        senderName: cleanMsg.senderName,
        timestamp: cleanMsg.timestamp || Date.now(),
        read: false,
      }),
      [`unreadCount.${recipientUid}`]: currentUnread + 1,
      [`unreadCount.${cleanMsg.senderId}`]: 0,
    });

    return true;
  } catch (error) {
    console.error("Error sending direct message:", error);
    return false;
  }
};

export const updateDirectChatInFirestore = async (chatId: string, updates: Partial<DirectChat>): Promise<boolean> => {
  try {
    const cleanUpdates = removeUndefinedFields({
      ...updates,
      updatedAt: Date.now()
    });
    const chatDocRef = doc(db, "direct_chats", chatId);
    await updateDoc(chatDocRef, cleanUpdates);
    return true;
  } catch (error) {
    console.error("Error updating direct chat in Firestore:", error);
    return false;
  }
};

export const clearDirectChatForUserInFirestore = async (chatId: string, userUid: string): Promise<boolean> => {
  try {
    const chatRef = doc(db, "direct_chats", chatId);
    await setDoc(chatRef, {
      clearedAt: {
        [userUid]: Date.now()
      }
    }, { merge: true });
    return true;
  } catch (error) {
    console.warn("Error clearing direct chat:", error);
    return false;
  }
};

export const deleteDirectMessageInFirestore = async (chatId: string, messageId: string): Promise<boolean> => {
  try {
    const msgRef = doc(db, "direct_chats", chatId, "messages", messageId);
    await deleteDoc(msgRef);
    return true;
  } catch (error) {
    console.warn("Error deleting direct message:", error);
    return false;
  }
};

export const deleteDirectChatEntirelyInFirestore = async (chatId: string): Promise<boolean> => {
  try {
    const messagesRef = collection(db, "direct_chats", chatId, "messages");
    const msgsSnap = await getDocs(messagesRef);
    const batch = writeBatch(db);
    msgsSnap.forEach((mDoc) => {
      batch.delete(mDoc.ref);
    });
    batch.delete(doc(db, "direct_chats", chatId));
    await batch.commit();
    return true;
  } catch (error) {
    console.warn("Batch direct chat delete failed, falling back to doc delete:", error);
    try {
      await deleteDoc(doc(db, "direct_chats", chatId));
      return true;
    } catch (err) {
      console.error("Error deleting direct chat entirely:", err);
      return false;
    }
  }
};

export const clearDirectChatUnreadInFirestore = async (chatId: string, userUid: string): Promise<boolean> => {
  try {
    const chatRef = doc(db, "direct_chats", chatId);
    await updateDoc(chatRef, {
      [`unreadCount.${userUid}`]: 0,
    });
    return true;
  } catch (error) {
    console.warn("Error clearing direct chat unread count:", error);
    return false;
  }
};

export const toggleDirectMessageReactionInFirestore = async (
  chatId: string,
  messageId: string,
  emoji: string,
  userUid: string
): Promise<boolean> => {
  try {
    const messageRef = doc(db, "direct_chats", chatId, "messages", messageId);
    const msgSnap = await getDoc(messageRef);
    if (!msgSnap.exists()) return false;

    const msgData = msgSnap.data() as DirectMessage;
    const reactions = msgData.reactions || {};
    const currentUsers = reactions[emoji] || [];

    let newUsers: string[];
    if (currentUsers.includes(userUid)) {
      newUsers = currentUsers.filter((u) => u !== userUid);
    } else {
      newUsers = [...currentUsers, userUid];
    }

    const newReactions = { ...reactions };
    if (newUsers.length === 0) {
      delete newReactions[emoji];
    } else {
      newReactions[emoji] = newUsers;
    }

    await updateDoc(messageRef, { reactions: newReactions });
    return true;
  } catch (error) {
    console.error("Error toggling direct message reaction:", error);
    return false;
  }
};

/**
 * Real-time Timer Synchronization across multiple devices for the same user account
 */
export const saveUserTimerState = async (
  uid: string,
  timerState: Partial<UserTimerState>
): Promise<boolean> => {
  if (!uid || uid === "guest") return false;
  try {
    const timerDocRef = doc(db, "users", uid, "timer", "current");
    const payload = {
      ...timerState,
      updatedAt: Date.now(),
    };
    await setDoc(timerDocRef, payload, { merge: true });
    return true;
  } catch (error: any) {
    console.warn("Error syncing timer state to Firestore:", error?.message || error);
    return false;
  }
};

export const subscribeToUserTimerState = (
  uid: string,
  onUpdate: (timer: UserTimerState | null) => void,
  onError?: (error: any) => void
) => {
  if (!uid || uid === "guest") {
    onUpdate(null);
    return () => {};
  }
  const timerDocRef = doc(db, "users", uid, "timer", "current");
  return onSnapshot(
    timerDocRef,
    (docSnap) => {
      if (docSnap.exists()) {
        onUpdate(docSnap.data() as UserTimerState);
      } else {
        onUpdate(null);
      }
    },
    (error) => {
      console.warn("Error in user timer snapshot listener:", error);
      if (onError) onError(error);
    }
  );
};

export const saveStudySessionToFirestore = async (
  uid: string,
  session: StudySessionRecord
): Promise<boolean> => {
  if (!uid || uid === "guest") return false;
  try {
    const sessionId = session.id || `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const sessionRef = doc(db, "users", uid, "study_sessions", sessionId);
    await setDoc(sessionRef, {
      ...session,
      id: sessionId,
      timestamp: session.timestamp || Date.now(),
    });
    return true;
  } catch (error) {
    console.warn("Error saving study session to Firestore:", error);
    return false;
  }
};

export const getStudySessionsFromFirestore = async (
  uid: string
): Promise<StudySessionRecord[]> => {
  if (!uid || uid === "guest") return [];
  try {
    const colRef = collection(db, "users", uid, "study_sessions");
    const snap = await getDocs(query(colRef, orderBy("timestamp", "desc"), limit(100)));
    const list: StudySessionRecord[] = [];
    snap.forEach((d) => {
      list.push(d.data() as StudySessionRecord);
    });
    return list;
  } catch (error) {
    console.warn("Error fetching study sessions from Firestore:", error);
    return [];
  }
};

export const saveSmartTimetablesToFirestore = async (
  uid: string | null,
  timetables: SmartTimetable[]
): Promise<boolean> => {
  const storageKey = uid && uid !== "guest" ? `smart_timetables_${uid}` : "smart_timetables_guest";
  try {
    localStorage.setItem(storageKey, JSON.stringify(timetables));
  } catch (e) {
    console.warn("Could not save smart timetables to localStorage:", e);
  }
  if (!uid || uid === "guest") return true;
  try {
    const docRef = doc(db, "users", uid, "smart_timetables", "all_timetables");
    const sanitized = sanitizeForFirestore({
      items: timetables,
      updatedAt: Date.now(),
    });
    await setDoc(docRef, sanitized, { merge: true });
    return true;
  } catch (err) {
    console.warn("Error saving smart timetables to Firestore:", err);
    return false;
  }
};

export const getSmartTimetablesFromFirestore = async (
  uid: string | null
): Promise<SmartTimetable[]> => {
  const storageKey = uid && uid !== "guest" ? `smart_timetables_${uid}` : "smart_timetables_guest";
  let localList: SmartTimetable[] = [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) localList = parsed;
    }
  } catch (e) {
    console.warn("Could not read smart timetables from localStorage:", e);
  }
  if (!uid || uid === "guest") return localList;
  try {
    const docRef = doc(db, "users", uid, "smart_timetables", "all_timetables");
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.items) && data.items.length > 0) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(data.items));
        } catch {
          // ignore localStorage quota errors
        }
        return data.items as SmartTimetable[];
      }
    }
    if (localList.length > 0) {
      await saveSmartTimetablesToFirestore(uid, localList);
    }
    return localList;
  } catch (err) {
    console.warn("Error fetching smart timetables from Firestore:", err);
    return localList;
  }
};
