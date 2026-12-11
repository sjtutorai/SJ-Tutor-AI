import axios from 'axios';
import fs from 'fs';
import path from 'path';

/**
 * Server-side Firebase Backend Service
 *
 * Reads the active project configuration from firebase-applet-config.json
 * (or environment variables) so server-side Firebase ID token verification
 * always targets the exact Firebase project configured for this app.
 */

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  hostingSite?: string;
  hostingUrl?: string;
}

let cachedAppletConfig: FirebaseAppletConfig | null = null;

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedAppletConfig) return cachedAppletConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        cachedAppletConfig = parsed as FirebaseAppletConfig;
        return cachedAppletConfig;
      }
    }
  } catch (err) {
    console.warn('[FirebaseBackendService] Could not read firebase-applet-config.json:', err);
  }
  cachedAppletConfig = {};
  return cachedAppletConfig;
}

const getFirebaseApiKey = (): string => {
  const appletConfig = loadFirebaseAppletConfig();
  const key =
    process.env.FIREBASE_API_KEY ||
    process.env.FIREBASE_CONSOLE_API_KEY ||
    appletConfig.apiKey ||
    '';
  return key.trim();
};

export interface FirebaseBackendStatus {
  hasApiKey: boolean;
  maskedApiKey: string;
  projectId: string;
  hostingSite: string;
  hostingUrl: string;
  hostingDomainAliases: string[];
  status: 'connected' | 'unconfigured';
}

export const getFirebaseBackendStatus = (): FirebaseBackendStatus => {
  const appletConfig = loadFirebaseAppletConfig();
  const apiKey = getFirebaseApiKey();
  const projectId = appletConfig.projectId || 'sj-tutorai';
  const hostingSite = appletConfig.hostingSite || projectId;
  const hostingUrl = appletConfig.hostingUrl || `https://${projectId}.web.app`;
  const maskedApiKey =
    apiKey && apiKey.length > 8
      ? `${apiKey.substring(0, 6)}...${apiKey.substring(apiKey.length - 4)}`
      : apiKey
      ? '***configured***'
      : 'not_set';

  return {
    hasApiKey: Boolean(apiKey),
    maskedApiKey,
    projectId,
    hostingSite,
    hostingUrl,
    hostingDomainAliases: [
      `https://${projectId}.web.app`,
      `https://${projectId}.firebaseapp.com`,
    ],
    status: apiKey ? 'connected' : 'unconfigured',
  };
};

/**
 * Server-side Firebase Identity Toolkit lookup
 * Verifies or retrieves account details via Google Identity Toolkit REST API
 */
export const verifyFirebaseUserWithBackend = async (
  idToken: string
): Promise<{ success: boolean; user?: any; error?: string }> => {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return {
      success: false,
      error: 'Firebase backend API key is not configured on the server.',
    };
  }

  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await axios.post(
      url,
      { idToken },
      { headers: { 'Content-Type': 'application/json' }, timeout: 8000 }
    );

    const users = response.data?.users;
    if (users && users.length > 0) {
      return { success: true, user: users[0] };
    }
    return { success: false, error: 'No user found for the provided token.' };
  } catch (error: any) {
    const errorMessage =
      error?.response?.data?.error?.message ||
      error?.message ||
      'Failed to verify token with Firebase backend.';
    return { success: false, error: errorMessage };
  }
};

/**
 * Server-side check if email exists in Firebase Auth
 */
export const checkFirebaseEmailWithBackend = async (
  email: string
): Promise<{ exists: boolean; error?: string }> => {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return {
      exists: false,
      error: 'Firebase backend API key is not configured on the server.',
    };
  }

  try {
    const appletConfig = loadFirebaseAppletConfig();
    const continueUri = appletConfig.hostingUrl || 'https://sj-tutorai.web.app';
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await axios.post(
      url,
      { identifier: email, continueUri },
      { headers: { 'Content-Type': 'application/json' }, timeout: 8000 }
    );

    const registered = Boolean(response.data?.registered);
    return { exists: registered };
  } catch (error: any) {
    return {
      exists: false,
      error: error?.response?.data?.error?.message || error?.message,
    };
  }
};
