import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, GithubAuthProvider, OAuthProvider } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  setLogLevel,
  enableNetwork,
  doc,
  getDocFromServer,
  Firestore,
} from "firebase/firestore";
import { getMessaging, isSupported } from "firebase/messaging";

import firebaseConfig from "./firebase-applet-config.json";
import { purgeBloatedLocalStorage } from "./utils/storageGuard";

// Clean legacy Firestore localStorage coordination keys immediately on startup
// to eliminate FIRESTORE INTERNAL ASSERTION FAILED (ID: b815) QuotaExceededError crashes.
purgeBloatedLocalStorage();

// Suppress noisy internal @firebase/firestore transport timeout console.error logs
try {
  setLogLevel("silent");
} catch {
  // Ignore if setLogLevel is unavailable
}

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

function createFirestoreInstance(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  if (isBrowser) {
    try {
      // memoryLocalCache eliminates multi-tab localStorage coordination QuotaExceededError (ID: b815).
      // experimentalForceLongPolling prevents mid-stream WebChannel transport switches on reverse proxies/Vercel
      // that trigger Firestore v12 WatchChangeAggregator internal assertion (ID: ca9 -> ID: b815).
      return initializeFirestore(
        app,
        {
          localCache: memoryLocalCache(),
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }
  return getFirestore(app, databaseId);
}

// Initialize Firebase Authentication and Firestore using exact databaseId from config
export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
googleProvider.addScope("email");
googleProvider.addScope("profile");
export const githubProvider = new GithubAuthProvider();
export const appleProvider = new OAuthProvider("apple.com");
export const yahooProvider = new OAuthProvider("yahoo.com");

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection check per Firebase integration guidelines
// Avoid calling enableNetwork() concurrently with initial onSnapshot listeners to prevent watch targetId races (ID: ca9)
async function testConnection() {
  if (!isBrowser) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  const checkOnce = () => getDocFromServer(doc(db, "test", "connection"));

  try {
    await checkOnce();
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    const code = String((error as { code?: string })?.code || "").toLowerCase();
    if (msg.includes("the client is offline") || code === "unavailable") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        await checkOnce();
        return;
      } catch (retryError) {
        const retryMsg =
          retryError instanceof Error ? retryError.message.toLowerCase() : String(retryError).toLowerCase();
        if (retryMsg.includes("the client is offline")) {
          console.error("Please check your Firebase configuration.");
        }
      }
    }
  }
}
testConnection();

// Automatically re-enable Firestore network when browser transitions back online
if (isBrowser) {
  window.addEventListener("online", () => {
    enableNetwork(db).catch(() => {});
  });
}

export const isFirestoreInternalAssertionError = (error: unknown): boolean => {
  if (!error) return false;
  const msg =
    error instanceof Error
      ? error.message
      : String((error as { message?: string })?.message || error);
  return (
    msg.includes("INTERNAL ASSERTION FAILED") ||
    msg.includes("Unexpected state (ID: b815)") ||
    msg.includes("Unexpected state (ID: ca9)")
  );
};

export const isFirestoreOfflineError = (error: unknown): boolean => {
  if (isBrowser && typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (!error) return false;
  const code = (error as { code?: string })?.code || "";
  const msg = (
    error instanceof Error ? error.message : String((error as { message?: string })?.message || error)
  ).toLowerCase();
  return (
    code === "unavailable" ||
    code === "failed-precondition" ||
    msg.includes("client is offline") ||
    msg.includes("offline") ||
    msg.includes("could not reach cloud firestore backend") ||
    msg.includes("network error")
  );
};

export const isFirestoreQuotaError = (error: unknown): boolean => {
  if (!error) return false;
  const code = String((error as { code?: string })?.code || "").toLowerCase();
  const msg = (
    error instanceof Error ? error.message : String((error as { message?: string })?.message || error)
  ).toLowerCase();
  return (
    code === "resource-exhausted" ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota exceeded") ||
    msg.includes("free daily write units")
  );
};

// Initialize messaging lazily
export const getFCM = async () => {
  try {
    if (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      (await isSupported())
    ) {
      return getMessaging(app);
    }
  } catch (e) {
    console.warn("FCM messaging initialization skipped:", e);
  }
  return null;
};
