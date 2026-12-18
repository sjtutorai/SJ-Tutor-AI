import { db, isFirestoreOfflineError } from "../firebaseConfig";
import { doc, getDoc, getDocFromCache, setDoc, serverTimestamp } from "firebase/firestore";
import type { User } from "firebase/auth";

export const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000; // 1 Year (365 days) in milliseconds
const LOGIN_WRITE_THROTTLE_MS = 15 * 60 * 1000;
const lastLoginWriteAtByUid = new Map<string, number>();

/**
 * Checks whether a Firebase User or Firestore profile belongs to a Google account login
 */
export const isGoogleUserAccount = (
  user?: Partial<User> | null,
  profileData?: Record<string, any> | null
): boolean => {
  if (user?.providerData && Array.isArray(user.providerData)) {
    if (
      user.providerData.some(
        (p) => p?.providerId === "google.com" || p?.providerId === "google"
      )
    ) {
      return true;
    }
  }
  const provider = String(
    profileData?.provider || (user as any)?.provider || ""
  ).toLowerCase();
  if (provider === "google" || provider === "google.com") {
    return true;
  }
  if (Array.isArray(profileData?.linkedProviders)) {
    if (
      profileData.linkedProviders.some(
        (p: string) =>
          String(p).toLowerCase() === "google" ||
          String(p).toLowerCase() === "google.com"
      )
    ) {
      return true;
    }
  }
  if (profileData?.isGoogleFreeYear) {
    return true;
  }
  return false;
};

/**
 * Resolves the 1-Year Free Achiever (Most Featured) Premium Plan for Google login users
 */
export const resolveGoogleOneYearPremiumPlan = (
  user?: Partial<User> | null,
  profileData?: Record<string, any> | null
) => {
  if (!isGoogleUserAccount(user, profileData)) {
    return null;
  }
  const now = Date.now();
  const planActivatedAt = Number(profileData?.planActivatedAt) || now;
  const planExpiryDate =
    Number(profileData?.planExpiryDate) || planActivatedAt + ONE_YEAR_MS;

  if (now < planExpiryDate) {
    return {
      planType: "Achiever" as const,
      credits: Math.max(99999, Number(profileData?.credits) || 99999),
      planActivatedAt,
      planExpiryDate,
      planDurationLabel: "1 Year Free (Google Login Offer)",
      isGoogleFreeYear: true,
      hasCompletedOnboarding: true,
    };
  }
  return null;
};

/**
 * Helper to get predefined membership & credits by email
 */
export const getMembershipByEmail = (email?: string | null) => {
  const normalized = email?.toLowerCase().trim() || "";
  if (normalized === "sjtutorai@gmail.com") {
    return {
      planType: "Achiever" as const,
      credits: 99999,
      role: "admin",
      hasCompletedOnboarding: true,
    };
  }
  if (normalized === "sadanandj2011@gmail.com") {
    return {
      planType: "Achiever" as const,
      credits: 99999,
      role: "student",
      hasCompletedOnboarding: true,
    };
  }
  if (normalized === "channabasavajyoti@gmail.com") {
    return {
      planType: "Achiever" as const,
      credits: 99999,
      role: "student",
      hasCompletedOnboarding: true,
    };
  }
  if (normalized === "krishay5712@gmail.com") {
    return {
      planType: "Scholar" as const,
      credits: 2000,
      role: "student",
      hasCompletedOnboarding: true,
    };
  }
  return null;
};

/**
 * Creates a new user profile in Firestore
 * @param user The Firebase Auth user object
 * @param initialData Optional initial profile data (e.g. language)
 */
export const createUserProfile = async (user: User, initialData?: Partial<any>) => {
  const membership = getMembershipByEmail(user.email);
  const googleOffer = resolveGoogleOneYearPremiumPlan(user, initialData);
  const userRef = doc(db, "users", user.uid);
  const now = Date.now();
  const providerId = user.providerData[0]?.providerId || initialData?.provider || "password";
  const isGoogle = providerId === "google.com" || providerId === "google" || Boolean(googleOffer);

  const newProfile = {
    uid: user.uid,
    name: user.displayName || initialData?.displayName || "",
    displayName: user.displayName || initialData?.displayName || "",
    email: user.email || "",
    photoURL: user.photoURL || initialData?.photoURL || "",
    provider: providerId,
    linkedProviders: isGoogle ? ["google"] : [providerId],
    class: "",
    language: initialData?.language || "English",
    role: membership?.role || "student",
    phoneNumber: user.phoneNumber || "",
    hasCompletedOnboarding: membership || googleOffer ? true : false,
    streak: 0,
    totalStudyTime: 0,
    points: 0,
    credits: membership
      ? membership.credits
      : googleOffer
      ? googleOffer.credits
      : 100,
    planType: membership
      ? membership.planType
      : googleOffer
      ? googleOffer.planType
      : "Free",
    ...(googleOffer
      ? {
          planActivatedAt: googleOffer.planActivatedAt,
          planExpiryDate: googleOffer.planExpiryDate,
          planDurationLabel: googleOffer.planDurationLabel,
          isGoogleFreeYear: true,
        }
      : {}),
    trialStartDate: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
    isActive: true,
    ...initialData,
  };

  const cleanedNewProfile = Object.fromEntries(
    Object.entries({
      ...newProfile,
      email: (newProfile.email || user.email || "").trim().toLowerCase(),
      isRegisteredInFirestore: true,
    }).filter(([, v]) => v !== undefined)
  );

  try {
    localStorage.setItem(`profile_${user.uid}`, JSON.stringify(cleanedNewProfile));
  } catch (err) {
    console.debug("Local profile cache write notice:", err);
  }

  try {
    await setDoc(userRef, cleanedNewProfile, { merge: true });
    return cleanedNewProfile;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn("Creating user profile deferred to offline cache:", (error as Error)?.message || error);
      return cleanedNewProfile;
    }
    console.warn("Error creating user profile in Firestore, retrying once:", error);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await setDoc(userRef, cleanedNewProfile, { merge: true });
    } catch (retryErr) {
      console.error("Retry creating user profile in Firestore failed:", retryErr);
    }
    return cleanedNewProfile;
  }
};

/**
 * Guarantees that an authenticated user has a discoverable directory document in
 * Firestore `users/{uid}` (and `sj_tutor_ids/{sjTutorId}` if assigned) so Find Friends,
 * Study Groups, and cross-device profile sync always find the student.
 */
export const ensureUserDirectoryDoc = async (
  uid: string,
  profileData: Partial<any>
): Promise<boolean> => {
  if (!uid || uid === "guest") return false;
  const normalizedEmail = String(profileData.email || "").trim().toLowerCase();
  const displayName = String(
    profileData.displayName ||
      profileData.name ||
      (normalizedEmail ? normalizedEmail.split("@")[0] : "Student")
  ).trim();
  const sjTutorId = String(profileData.sjTutorId || profileData.registrationNumber || "").trim();

  const payload = Object.fromEntries(
    Object.entries({
      uid,
      displayName,
      name: displayName,
      email: normalizedEmail,
      photoURL: profileData.photoURL || "",
      ...(sjTutorId ? { sjTutorId, registrationNumber: profileData.registrationNumber || sjTutorId } : {}),
      ...(profileData.grade ? { grade: profileData.grade } : {}),
      ...(profileData.board ? { board: profileData.board } : {}),
      ...(profileData.institution ? { institution: profileData.institution } : {}),
      ...(profileData.planType ? { planType: profileData.planType } : {}),
      ...(typeof profileData.credits === "number" ? { credits: profileData.credits } : {}),
      ...(profileData.isGoogleFreeYear ? { isGoogleFreeYear: true } : {}),
      hasCompletedOnboarding: true,
      isRegisteredInFirestore: true,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).filter(([, v]) => v !== undefined)
  );

  const writeOnce = async () => {
    await setDoc(doc(db, "users", uid), payload, { merge: true });
    if (sjTutorId && !sjTutorId.includes("/")) {
      await setDoc(
        doc(db, "sj_tutor_ids", sjTutorId.toUpperCase()),
        {
          sjTutorId: sjTutorId.toUpperCase(),
          userId: uid,
          displayName,
          email: normalizedEmail,
          updatedAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
    }
  };

  try {
    await writeOnce();
    return true;
  } catch (err) {
    console.warn(`[userService] ensureUserDirectoryDoc initial write failed for ${uid}, retrying:`, err);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await writeOnce();
      return true;
    } catch (retryErr) {
      console.error(`[userService] ensureUserDirectoryDoc retry failed for ${uid}:`, retryErr);
      return false;
    }
  }
};

/**
 * Updates an existing user profile in Firestore
 * @param uid The user's UID
 * @param data The data to update
 */
export const updateUserProfile = async (uid: string, data: Partial<any>) => {
  // Remove undefined values to avoid Firestore serialization errors
  const cleaned = Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined)
  );

  // Keep local cache in sync immediately
  try {
    const currentRaw = localStorage.getItem(`profile_${uid}`);
    const current = currentRaw ? JSON.parse(currentRaw) : {};
    localStorage.setItem(`profile_${uid}`, JSON.stringify({ ...current, ...cleaned }));
  } catch (err) {
    console.debug("Local profile cache write notice:", err);
  }

  try {
    const userRef = doc(db, "users", uid);
    await setDoc(
      userRef,
      {
        ...cleaned,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn("Updating user profile deferred (offline mode):", (error as Error)?.message || error);
      return;
    }
    console.warn("Error updating user profile in Firestore:", error);
    throw error;
  }
};

/**
 * Gets the current user profile from Firestore, creating it if it doesn't exist.
 * Also updates lastLoginAt and basic profile info on every login.
 * Seamlessly leverages local storage cache to eliminate blank/empty profile states.
 * @param user The Firebase Auth user object
 */
export const getCurrentUserProfile = async (user: User) => {
  // Read local cache immediately to ensure instant display & offline resilience
  let cachedProfile: any = null;
  try {
    const local = localStorage.getItem(`profile_${user.uid}`);
    if (local) {
      cachedProfile = JSON.parse(local);
    }
  } catch (e) {
    console.warn("Failed reading cached profile:", e);
  }

  const membership = getMembershipByEmail(user.email);
  const googleOffer = resolveGoogleOneYearPremiumPlan(user, cachedProfile);

  const buildFallbackProfile = () => {
    if (cachedProfile) {
      return {
        ...cachedProfile,
        uid: user.uid,
        email: cachedProfile.email || user.email || "",
        displayName: cachedProfile.displayName || cachedProfile.name || user.displayName || "",
        name: cachedProfile.name || cachedProfile.displayName || user.displayName || "",
        photoURL: cachedProfile.photoURL || user.photoURL || "",
        ...(googleOffer
          ? {
              planType: googleOffer.planType,
              credits: Math.max(googleOffer.credits, cachedProfile.credits || 0),
              planActivatedAt: googleOffer.planActivatedAt,
              planExpiryDate: googleOffer.planExpiryDate,
              planDurationLabel: googleOffer.planDurationLabel,
              isGoogleFreeYear: true,
            }
          : {}),
      };
    }
    const synthesized = {
      uid: user.uid,
      name: user.displayName || "",
      displayName: user.displayName || "",
      email: user.email || "",
      photoURL: user.photoURL || "",
      credits: membership
        ? membership.credits
        : googleOffer
        ? googleOffer.credits
        : 100,
      planType: membership
        ? membership.planType
        : googleOffer
        ? googleOffer.planType
        : "Free",
      ...(googleOffer
        ? {
            planActivatedAt: googleOffer.planActivatedAt,
            planExpiryDate: googleOffer.planExpiryDate,
            planDurationLabel: googleOffer.planDurationLabel,
            isGoogleFreeYear: true,
          }
        : {}),
      hasCompletedOnboarding: membership || googleOffer ? true : false,
      role: membership?.role || "student",
      trialStartDate: Date.now(),
    };
    try {
      localStorage.setItem(`profile_${user.uid}`, JSON.stringify(synthesized));
    } catch {
      // Ignore storage quota issues
    }
    return synthesized;
  };

  const fetchProfileFromDb = async () => {
    try {
      const userRef = doc(db, "users", user.uid);
      let docSnap;
      try {
        docSnap = await getDoc(userRef);
      } catch (readErr) {
        if (isFirestoreOfflineError(readErr)) {
          try {
            docSnap = await getDocFromCache(userRef);
          } catch {
            return buildFallbackProfile();
          }
        } else {
          throw readErr;
        }
      }

      if (docSnap && docSnap.exists()) {
        const data = docSnap.data();
        const activeGoogleOffer = resolveGoogleOneYearPremiumPlan(user, data);
        const trialStartDate = data.trialStartDate || Date.now();
        const planType = membership 
          ? membership.planType 
          : activeGoogleOffer
          ? activeGoogleOffer.planType
          : (data.planType || "Free");
        const credits = membership 
          ? Math.max(membership.credits, data.credits || membership.credits) 
          : activeGoogleOffer
          ? Math.max(activeGoogleOffer.credits, data.credits || activeGoogleOffer.credits)
          : (data.credits ?? 100);

        // Background update login info at most once per 15 minutes (or immediately if plan/trial needs backfill)
        try {
          const needsMembershipBackfill = Boolean(
            membership && (data.planType !== membership.planType || (data.credits ?? 0) < membership.credits)
          );
          const needsGoogleOfferBackfill = Boolean(
            activeGoogleOffer &&
              (data.planType !== activeGoogleOffer.planType ||
                (data.credits ?? 0) < activeGoogleOffer.credits ||
                !data.isGoogleFreeYear)
          );
          const needsTrialBackfill = !data.trialStartDate;
          const lastWrittenAt = lastLoginWriteAtByUid.get(user.uid) || 0;
          const shouldWriteLoginStamp = Date.now() - lastWrittenAt >= LOGIN_WRITE_THROTTLE_MS;

          if (needsMembershipBackfill || needsGoogleOfferBackfill || needsTrialBackfill || shouldWriteLoginStamp) {
            const updatePayload: Record<string, any> = {
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              name: data.displayName || data.name || user.displayName || "",
              displayName: data.displayName || data.name || user.displayName || "",
              email: data.email || user.email || "",
              photoURL: data.photoURL || user.photoURL || "",
            };
            if (membership) {
              updatePayload.planType = membership.planType;
              updatePayload.credits = credits;
              if (membership.role) updatePayload.role = membership.role;
              updatePayload.hasCompletedOnboarding = true;
            } else if (activeGoogleOffer) {
              updatePayload.planType = activeGoogleOffer.planType;
              updatePayload.credits = credits;
              updatePayload.planActivatedAt = activeGoogleOffer.planActivatedAt;
              updatePayload.planExpiryDate = activeGoogleOffer.planExpiryDate;
              updatePayload.planDurationLabel = activeGoogleOffer.planDurationLabel;
              updatePayload.isGoogleFreeYear = true;
              updatePayload.provider = data.provider || "google.com";
              updatePayload.hasCompletedOnboarding = true;
            }
            if (needsTrialBackfill) {
              updatePayload.trialStartDate = trialStartDate;
            }
            const cleanedPayload = Object.fromEntries(
              Object.entries(updatePayload).filter(([, v]) => v !== undefined)
            );
            lastLoginWriteAtByUid.set(user.uid, Date.now());
            setDoc(userRef, cleanedPayload, { merge: true }).catch((err) => {
              console.debug("Background update login info notice:", err);
            });
          }
        } catch (updateError) {
          console.debug("Error preparing user login update:", updateError);
        }

        const fullProfile = {
          ...data,
          planType,
          credits,
          ...(activeGoogleOffer
            ? {
                planActivatedAt: activeGoogleOffer.planActivatedAt,
                planExpiryDate: activeGoogleOffer.planExpiryDate,
                planDurationLabel: activeGoogleOffer.planDurationLabel,
                isGoogleFreeYear: true,
              }
            : {}),
          trialStartDate,
          uid: user.uid,
          name: data.displayName || data.name || user.displayName || "",
          displayName: data.displayName || data.name || user.displayName || "",
          email: data.email || user.email || "",
          photoURL: data.photoURL || user.photoURL || "",
          isRegisteredInFirestore: true,
          hasCompletedOnboarding: membership || activeGoogleOffer ? true : (data.hasCompletedOnboarding ?? true),
        };

        // Cache the complete, hydrated profile
        try {
          localStorage.setItem(`profile_${user.uid}`, JSON.stringify(fullProfile));
        } catch (err) {
          console.debug("Profile localStorage cache write notice:", err);
        }

        return fullProfile;
      } else {
        // Create new profile in Firestore immediately so user is discoverable in Find Friends & Groups
        const newProfile = await createUserProfile(user);
        const res = {
          ...newProfile,
          isRegisteredInFirestore: true,
        };
        try {
          localStorage.setItem(`profile_${user.uid}`, JSON.stringify(res));
        } catch (err) {
          console.debug("New profile localStorage cache write notice:", err);
        }
        return res;
      }
    } catch (error) {
      if (isFirestoreOfflineError(error)) {
        console.warn("User profile loaded from local cache (client is offline).");
      } else {
        console.warn("Could not fetch user profile from Firestore, using local cache:", error);
      }
      return buildFallbackProfile();
    }
  };

  // If we already have a cached profile with rich data, return it if the network takes longer than 2.5s,
  // while still letting the background fetch refresh the cache and sync.
  if (cachedProfile && (cachedProfile.displayName || cachedProfile.class || cachedProfile.sjTutorId)) {
    const timeoutFallback = new Promise<any>((resolve) => {
      setTimeout(() => {
        resolve(buildFallbackProfile());
      }, 2500);
    });
    return Promise.race([fetchProfileFromDb(), timeoutFallback]);
  }

  // Otherwise wait for Firestore to respond
  return fetchProfileFromDb();
};

