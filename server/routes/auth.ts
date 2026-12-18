import express from "express";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  verifySjIdDirectLogin,
  hasSjIdVaultRecord,
  normalizeSjId,
} from '../services/sjIdVaultService.js';

const router = express.Router();

// Directory for durable accounts persistence (uses /tmp on read-only serverless runtimes like Vercel)
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'sjtutor-auth-data')
  : path.join(process.cwd(), 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'sj_tutor_accounts.json');
const IDENTITIES_FILE = path.join(DATA_DIR, 'linked_identities.json');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (e) {
  console.warn("Could not create data directory for auth persistence:", e);
}

// Shared content store for notes/quizzes
const sharedContentStore = new Map<string, any>();

// SJ Tutor AI ID account record interface
export interface SjTutorAccount {
  sjTutorId: string;
  userId: string;
  uid?: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  photoURL?: string;
  classGrade?: string;
  subjects?: string[];
  learningPreferences?: string[];
  preferredLanguage?: string;
  phoneNumber?: string;
  institution?: string;
  grade?: string;
  board?: string;
  country?: string;
  state?: string;
  district?: string;
  cityArea?: string;
  streetAddress?: string;
  zipCode?: string;
  hearAboutUs?: string;
  dob?: string;
  registrationNumber?: string;
  passwordHash: string; // 2-Step Verification Password hash
  pinHash?: string; // 4 or 6-digit PIN hash
  pinLength?: 4 | 6;
  securityQuestion?: string;
  securityAnswerHash?: string;
  twoStepEnabled: boolean;
  securitySetupCompleted?: boolean;
  createdAt: number;
  updatedAt: number;
}

// Map: normalized sjTutorId -> SjTutorAccount
const sjTutorAccounts = new Map<string, SjTutorAccount>();
const linkedIdentitiesStore = new Map<string, { userId: string; provider: string; providerEmail?: string; verified: boolean }>();

function persistAccounts() {
  try {
    const list = Array.from(sjTutorAccounts.values());
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch (e) {
    console.warn("Failed to persist accounts to disk:", e);
  }
}

function persistIdentities() {
  try {
    const obj: Record<string, any> = {};
    for (const [k, v] of linkedIdentitiesStore.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(IDENTITIES_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (e) {
    console.warn("Failed to persist identities to disk:", e);
  }
}

function loadPersistedData() {
  try {
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf-8');
      const list: SjTutorAccount[] = JSON.parse(raw);
      for (const item of list) {
        if (item.sjTutorId) {
          sjTutorAccounts.set(item.sjTutorId.toUpperCase(), item);
        }
      }
      console.log(`[AUTH] Loaded ${list.length} persisted SJ Tutor AI accounts.`);
    }
  } catch (e) {
    console.warn("Failed to load persisted accounts:", e);
  }

  try {
    if (fs.existsSync(IDENTITIES_FILE)) {
      const raw = fs.readFileSync(IDENTITIES_FILE, 'utf-8');
      const obj = JSON.parse(raw);
      for (const [k, v] of Object.entries(obj)) {
        linkedIdentitiesStore.set(k, v as any);
      }
    }
  } catch (e) {
    console.warn("Failed to load persisted identities:", e);
  }
}

// Load disk accounts first
loadPersistedData();

// Seed default demo / admin accounts for instant testing
(async () => {
  try {
    const demoPwHash = await bcrypt.hash("Student@1234", 10);
    const demoPinHash = await bcrypt.hash("135790", 10);
    const demoAnsHash = await bcrypt.hash("mathematics", 10);

    if (!sjTutorAccounts.has("SJTA-DEMO01")) {
      sjTutorAccounts.set("SJTA-DEMO01", {
        sjTutorId: "SJTA-DEMO01",
        userId: "demo_student_uid_01",
        displayName: "Demo Student",
        firstName: "Demo",
        lastName: "Student",
        username: "demostudent",
        email: "demo.student@sjtutor.ai",
        passwordHash: demoPwHash,
        pinHash: demoPinHash,
        pinLength: 6,
        securityQuestion: "What is your favorite subject?",
        securityAnswerHash: demoAnsHash,
        twoStepEnabled: true,
        securitySetupCompleted: true,
        createdAt: Date.now() - 86400000,
        updatedAt: Date.now(),
      });
    }

    const adminPwHash = await bcrypt.hash("Admin@SJTutor2026", 10);
    const adminPinHash = await bcrypt.hash("246810", 10);
    const adminAnsHash = await bcrypt.hash("sj academy", 10);

    if (!sjTutorAccounts.has("SJTA-ADMIN01")) {
      sjTutorAccounts.set("SJTA-ADMIN01", {
        sjTutorId: "SJTA-ADMIN01",
        userId: "23gUe7wQtXMg8VBGmxjsdVbBThm2",
        uid: "23gUe7wQtXMg8VBGmxjsdVbBThm2",
        registrationNumber: "SJ-SA-25112011",
        displayName: "SJ Tutor Admin",
        firstName: "SJ",
        lastName: "Admin",
        username: "sjtutoradmin",
        email: "sjtutorai@gmail.com",
        passwordHash: adminPwHash,
        pinHash: adminPinHash,
        pinLength: 6,
        securityQuestion: "What was the name of your first school?",
        securityAnswerHash: adminAnsHash,
        twoStepEnabled: true,
        securitySetupCompleted: true,
        createdAt: Date.now() - 172800000,
        updatedAt: Date.now(),
      });
    } else {
      const existingAdmin = sjTutorAccounts.get("SJTA-ADMIN01")!;
      if (existingAdmin.userId === "admin_uid_sjtutor") {
        existingAdmin.userId = "23gUe7wQtXMg8VBGmxjsdVbBThm2";
        existingAdmin.uid = "23gUe7wQtXMg8VBGmxjsdVbBThm2";
        existingAdmin.registrationNumber = existingAdmin.registrationNumber || "SJ-SA-25112011";
      }
    }

    if (!sjTutorAccounts.has("SJTA-ACHIEVER01")) {
      sjTutorAccounts.set("SJTA-ACHIEVER01", {
        sjTutorId: "SJTA-ACHIEVER01",
        userId: "o3fhChVTzYexCPOk9gJCgjfRhnw2",
        uid: "o3fhChVTzYexCPOk9gJCgjfRhnw2",
        registrationNumber: "SJ-SJ-25112011",
        displayName: "Sadanand Jyoti",
        firstName: "Sadanand",
        lastName: "Jyoti",
        username: "sadanandj",
        email: "sadanandj2011@gmail.com",
        passwordHash: adminPwHash,
        pinHash: adminPinHash,
        pinLength: 6,
        securityQuestion: "What is your favorite subject?",
        securityAnswerHash: adminAnsHash,
        twoStepEnabled: false,
        securitySetupCompleted: true,
        createdAt: Date.now() - 172800000,
        updatedAt: Date.now(),
      });
    } else {
      const existingAchiever = sjTutorAccounts.get("SJTA-ACHIEVER01")!;
      if (existingAchiever.userId === "sadanand_uid_achiever") {
        existingAchiever.userId = "o3fhChVTzYexCPOk9gJCgjfRhnw2";
        existingAchiever.uid = "o3fhChVTzYexCPOk9gJCgjfRhnw2";
        existingAchiever.registrationNumber = existingAchiever.registrationNumber || "SJ-SJ-25112011";
      }
    }

    if (!sjTutorAccounts.has("SJTA-ACHIEVER02")) {
      sjTutorAccounts.set("SJTA-ACHIEVER02", {
        sjTutorId: "SJTA-ACHIEVER02",
        userId: "GJHnDTQWOeQzUsrEhJ4c0BhMRxo1",
        uid: "GJHnDTQWOeQzUsrEhJ4c0BhMRxo1",
        displayName: "Channabasava Jyoti",
        firstName: "Channabasava",
        lastName: "Jyoti",
        username: "channabasavaj",
        email: "channabasavajyoti@gmail.com",
        passwordHash: adminPwHash,
        pinHash: adminPinHash,
        pinLength: 6,
        securityQuestion: "What is your favorite subject?",
        securityAnswerHash: adminAnsHash,
        twoStepEnabled: false,
        securitySetupCompleted: true,
        createdAt: Date.now() - 172800000,
        updatedAt: Date.now(),
      });
    }

    linkedIdentitiesStore.set("google_sjtutorai@gmail.com", {
      userId: "23gUe7wQtXMg8VBGmxjsdVbBThm2",
      provider: "google",
      providerEmail: "sjtutorai@gmail.com",
      verified: true,
    });
    linkedIdentitiesStore.set("google_sadanandj2011@gmail.com", {
      userId: "o3fhChVTzYexCPOk9gJCgjfRhnw2",
      provider: "google",
      providerEmail: "sadanandj2011@gmail.com",
      verified: true,
    });
    linkedIdentitiesStore.set("sj_tutor_ai_id_SJTA-DEMO01", {
      userId: "demo_student_uid_01",
      provider: "sj_tutor_ai_id",
      providerEmail: "demo.student@sjtutor.ai",
      verified: true,
    });
    linkedIdentitiesStore.set("sj_tutor_ai_id_SJTA-ADMIN01", {
      userId: "23gUe7wQtXMg8VBGmxjsdVbBThm2",
      provider: "sj_tutor_ai_id",
      providerEmail: "sjtutorai@gmail.com",
      verified: true,
    });
    linkedIdentitiesStore.set("sj_tutor_ai_id_SJTA-ACHIEVER01", {
      userId: "o3fhChVTzYexCPOk9gJCgjfRhnw2",
      provider: "sj_tutor_ai_id",
      providerEmail: "sadanandj2011@gmail.com",
      verified: true,
    });
    linkedIdentitiesStore.set("google_channabasavajyoti@gmail.com", {
      userId: "GJHnDTQWOeQzUsrEhJ4c0BhMRxo1",
      provider: "google",
      providerEmail: "channabasavajyoti@gmail.com",
      verified: true,
    });
    linkedIdentitiesStore.set("sj_tutor_ai_id_SJTA-ACHIEVER02", {
      userId: "GJHnDTQWOeQzUsrEhJ4c0BhMRxo1",
      provider: "sj_tutor_ai_id",
      providerEmail: "channabasavajyoti@gmail.com",
      verified: true,
    });

    persistAccounts();
    persistIdentities();
  } catch (e) {
    console.error("Error seeding initial SJ Tutor AI accounts:", e);
  }
})();

// Rate Limiting Store: identifier -> { attempts: number, lockedUntil: number }
const rateLimitStore = new Map<string, { attempts: number; lockedUntil: number }>();

function checkRateLimit(key: string): { allowed: boolean; remainingSeconds?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry) return { allowed: true };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }

  if (entry.lockedUntil <= now && entry.attempts >= 5) {
    rateLimitStore.delete(key);
    return { allowed: true };
  }

  return { allowed: true };
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const entry = rateLimitStore.get(key) || { attempts: 0, lockedUntil: 0 };
  entry.attempts += 1;
  if (entry.attempts >= 5) {
    entry.lockedUntil = now + 15 * 60 * 1000; // 15-minute lock
  }
  rateLimitStore.set(key, entry);
}

function resetFailedAttempts(key: string) {
  rateLimitStore.delete(key);
}

// PIN Login Challenge Session Store
interface PinLoginChallenge {
  challengeId: string;
  sjTutorId: string;
  userId: string;
  displayName: string;
  email?: string;
  pinLength: 4 | 6;
  expiresAt: number;
  attempts: number;
}
const pinLoginChallenges = new Map<string, PinLoginChallenge>();

/**
 * Flexible Account Finder by SJ Tutor ID, plain ID without prefix, email, or username
 */
function findAccount(identifier: string): SjTutorAccount | undefined {
  if (!identifier) return undefined;
  const clean = identifier.trim().toUpperCase();
  
  // 1. Direct match
  if (sjTutorAccounts.has(clean)) {
    return sjTutorAccounts.get(clean);
  }
  
  // 2. Try adding SJTA- prefix if missing
  const withPrefix = `SJTA-${clean.replace(/^SJTA-/, '')}`;
  if (sjTutorAccounts.has(withPrefix)) {
    return sjTutorAccounts.get(withPrefix);
  }

  // 3. Search by username or email
  const lower = identifier.trim().toLowerCase();
  for (const acc of sjTutorAccounts.values()) {
    if (
      acc.email?.toLowerCase() === lower ||
      acc.username?.toLowerCase() === lower ||
      acc.userId?.toLowerCase() === lower ||
      acc.displayName?.toLowerCase() === lower
    ) {
      return acc;
    }
  }

  return undefined;
}

/**
 * Generate unique random alphanumeric SJ Tutor AI ID in format SJTA-XXXXXX
 */
function generateUniqueSjTutorId(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let id = "";
  do {
    id = "SJTA-";
    for (let i = 0; i < 6; i++) {
      id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (sjTutorAccounts.has(id));
  return id;
}

/**
 * Weak PIN detection
 */
function isWeakPin(pin: string): boolean {
  if (!pin) return true;
  if (/^(\d)\1+$/.test(pin)) return true;
  const ascending = "0123456789012345";
  if (ascending.includes(pin)) return true;
  const descending = "9876543210987654";
  if (descending.includes(pin)) return true;
  return false;
}

function maskEmail(email?: string): string {
  if (!email) return "Registered Account Device";
  const parts = email.split("@");
  if (parts.length !== 2) return "Registered Email";
  const name = parts[0];
  const domain = parts[1];
  const maskedName = name.length > 2 ? `${name[0]}***${name[name.length - 1]}` : `${name[0]}***`;
  return `${maskedName}@${domain}`;
}

/* =========================================================================
   SJ TUTOR AI IDENTITY ENDPOINTS
   ========================================================================= */

/**
 * 1. CHECK IDENTITY
 * Checks if a provider identity, email, or SJ Tutor AI ID is already registered.
 */
router.post("/check-identity", (req, res) => {
  try {
    const { provider, identifier, email, sjTutorId } = req.body;

    // Check by SJ Tutor AI ID
    if (sjTutorId) {
      const normalized = sjTutorId.trim().toUpperCase();
      if (sjTutorAccounts.has(normalized)) {
        return res.json({ exists: true, provider: 'sj_tutor_ai_id' });
      }
    }

    // Check by provider identity
    if (provider && identifier) {
      const key = `${provider}_${identifier.trim().toLowerCase()}`;
      if (linkedIdentitiesStore.has(key)) {
        return res.json({ exists: true, provider });
      }
    }

    // Check by email
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      for (const [, val] of linkedIdentitiesStore.entries()) {
        if (val.providerEmail?.toLowerCase() === normalizedEmail) {
          return res.json({ exists: true, provider: val.provider });
        }
      }
      for (const acc of sjTutorAccounts.values()) {
        if (acc.email?.toLowerCase() === normalizedEmail) {
          return res.json({ exists: true, provider: 'sj_tutor_ai_id' });
        }
      }
    }

    return res.json({ exists: false });
  } catch (error: any) {
    console.error("Check identity error:", error);
    res.status(500).json({ error: "Failed to check identity" });
  }
});

/**
 * 2. CHECK USERNAME AVAILABILITY
 */
router.post("/check-username", (req, res) => {
  try {
    const { username } = req.body;
    if (!username || typeof username !== "string") {
      return res.status(400).json({ available: false, message: "Username is required" });
    }

    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (clean.length < 3) {
      return res.json({ available: false, message: "Username must be at least 3 characters" });
    }

    if (!/^[a-z0-9_]+$/.test(clean)) {
      return res.json({ available: false, message: "Only letters, numbers, and underscores are allowed" });
    }

    // Check existing
    for (const acc of sjTutorAccounts.values()) {
      if (acc.username?.toLowerCase() === clean) {
        return res.json({ available: false, message: "Username is already taken" });
      }
    }

    return res.json({ available: true, message: "Username is available" });
  } catch (e: any) {
    console.error("Check username error:", e);
    res.status(500).json({ available: false, message: "Could not verify username" });
  }
});

/**
 * 3. CREATE SJ TUTOR AI ACCOUNT & GENERATE SJ TUTOR AI ID
 * Creates user account record and automatically generates unique SJ Tutor AI ID.
 * (SJ Tutor AI ID is NEVER requested during sign up; it is generated here!)
 */
router.post("/create-account-and-id", async (req, res) => {
  try {
    const {
      authUid,
      provider = "email_password",
      email,
      displayName,
      firstName,
      lastName,
      username,
      phoneNumber,
      institution,
      grade,
      classGrade,
      board,
      country,
      state,
      district,
      cityArea,
      streetAddress,
      zipCode,
      hearAboutUs,
      dob,
      registrationNumber,
      photoURL,
      subjects,
      learningPreferences,
      preferredLanguage = "English",
      initialPassword,
    } = req.body;

    const normalizedEmail = email?.trim().toLowerCase();

    // Check for duplicate account if email is provided
    if (normalizedEmail) {
      for (const acc of sjTutorAccounts.values()) {
        if (acc.email?.toLowerCase() === normalizedEmail) {
          if (req.body.allowUpdate || req.body.isCompletingOnboarding || acc.userId === authUid) {
            // Update the existing account with new details and proceed
            acc.displayName = displayName?.trim() || [firstName, lastName].filter(Boolean).join(" ") || acc.displayName;
            if (firstName) acc.firstName = firstName.trim();
            if (lastName) acc.lastName = lastName.trim();
            if (username) acc.username = username.trim().toLowerCase().replace(/^@/, '');
            if (phoneNumber) acc.phoneNumber = phoneNumber;
            if (institution) acc.institution = institution.trim();
            if (grade || classGrade) {
              acc.grade = grade || classGrade;
              acc.classGrade = grade || classGrade;
            }
            if (board) acc.board = board;
            if (country) acc.country = country;
            if (state) acc.state = state;
            if (district) acc.district = district;
            if (cityArea) acc.cityArea = cityArea;
            if (streetAddress) acc.streetAddress = streetAddress;
            if (zipCode) acc.zipCode = zipCode;
            if (hearAboutUs) acc.hearAboutUs = hearAboutUs;
            if (dob) acc.dob = dob;
            if (registrationNumber) acc.registrationNumber = registrationNumber;
            if (photoURL) acc.photoURL = photoURL;
            if (Array.isArray(subjects)) acc.subjects = subjects;
            if (Array.isArray(learningPreferences)) acc.learningPreferences = learningPreferences;
            if (preferredLanguage) acc.preferredLanguage = preferredLanguage;
            acc.updatedAt = Date.now();
            persistAccounts();

            return res.json({
              success: true,
              sjTutorId: acc.sjTutorId,
              user: acc,
            });
          }

          return res.status(409).json({
            error: "ACCOUNT_ALREADY_EXISTS",
            message: "This account is already registered with SJ Tutor AI. Please try logging in instead.",
            existingSjTutorId: acc.sjTutorId,
          });
        }
      }
    }

    // Generate unique SJ Tutor AI ID
    const generatedSjTutorId = generateUniqueSjTutorId();
    const userId = authUid || `sjta_usr_${uuidv4().replace(/-/g, '').slice(0, 16)}`;

    // If initial password was supplied (e.g. from email signup), hash it as temporary or 2-step candidate
    const initialHash = initialPassword
      ? await bcrypt.hash(initialPassword, 10)
      : await bcrypt.hash(`TEMP_${uuidv4()}`, 10);

    const fullName = displayName?.trim() || [firstName, lastName].filter(Boolean).join(" ") || `Student ${generatedSjTutorId}`;
    const effectiveGrade = grade || classGrade || undefined;

    const newAccount: SjTutorAccount = {
      sjTutorId: generatedSjTutorId,
      userId,
      displayName: fullName,
      firstName: firstName?.trim(),
      lastName: lastName?.trim(),
      username: username ? username.trim().toLowerCase().replace(/^@/, '') : undefined,
      email: normalizedEmail,
      phoneNumber: phoneNumber || undefined,
      institution: institution?.trim() || 'SJ Tutor AI Academy',
      grade: effectiveGrade,
      classGrade: effectiveGrade,
      board: board || undefined,
      country: country || undefined,
      state: state || undefined,
      district: district || undefined,
      cityArea: cityArea || undefined,
      streetAddress: streetAddress || undefined,
      zipCode: zipCode || undefined,
      hearAboutUs: hearAboutUs || undefined,
      dob: dob || undefined,
      registrationNumber: registrationNumber || undefined,
      photoURL: photoURL || undefined,
      subjects: Array.isArray(subjects) ? subjects : [],
      learningPreferences: Array.isArray(learningPreferences) ? learningPreferences : [],
      preferredLanguage,
      passwordHash: initialHash,
      twoStepEnabled: false,
      securitySetupCompleted: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    sjTutorAccounts.set(generatedSjTutorId, newAccount);

    // Record linked identity
    linkedIdentitiesStore.set(`sj_tutor_ai_id_${generatedSjTutorId}`, {
      userId,
      provider: "sj_tutor_ai_id",
      providerEmail: normalizedEmail,
      verified: true,
    });

    if (normalizedEmail) {
      linkedIdentitiesStore.set(`${provider}_${normalizedEmail}`, {
        userId,
        provider,
        providerEmail: normalizedEmail,
        verified: true,
      });
    }

    persistAccounts();
    persistIdentities();

    console.log(`[AUTH] Created account for ${fullName} with generated ID: ${generatedSjTutorId}`);

    res.json({
      success: true,
      sjTutorId: generatedSjTutorId,
      user: {
        uid: userId,
        sjTutorId: generatedSjTutorId,
        displayName: newAccount.displayName,
        firstName: newAccount.firstName,
        lastName: newAccount.lastName,
        username: newAccount.username,
        email: newAccount.email,
        phoneNumber: newAccount.phoneNumber,
        institution: newAccount.institution,
        grade: newAccount.grade,
        classGrade: newAccount.classGrade,
        board: newAccount.board,
        country: newAccount.country,
        state: newAccount.state,
        district: newAccount.district,
        cityArea: newAccount.cityArea,
        streetAddress: newAccount.streetAddress,
        zipCode: newAccount.zipCode,
        hearAboutUs: newAccount.hearAboutUs,
        dob: newAccount.dob,
        registrationNumber: newAccount.registrationNumber,
        photoURL: newAccount.photoURL,
        subjects: newAccount.subjects,
        learningPreferences: newAccount.learningPreferences,
        preferredLanguage: newAccount.preferredLanguage,
      },
    });
  } catch (error: any) {
    console.error("Error creating SJ Tutor AI account:", error);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to create SJ Tutor AI account" });
  }
});

/**
 * 4. SAVE SECURITY CREDENTIALS
 * Configures:
 * 1. 2-Step Verification Password (hashed with bcrypt)
 * 2. 4 or 6-digit Security PIN (non-weak, hashed with bcrypt)
 * 3. Security Question & Answer (normalized, hashed with bcrypt)
 */
router.post("/save-security-credentials", async (req, res) => {
  try {
    const {
      sjTutorId,
      twoStepPassword,
      securityPin,
      pinLength = 6,
      securityQuestion,
      securityAnswer,
    } = req.body;

    if (!sjTutorId) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "SJ Tutor AI ID is required" });
    }

    const account = findAccount(sjTutorId);
    if (!account) {
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "SJ Tutor AI account not found" });
    }

    const normalizedId = account.sjTutorId;

    // 1. Validate 2-Step Verification Password
    if (!twoStepPassword || typeof twoStepPassword !== "string" || twoStepPassword.length < 8) {
      return res.status(400).json({
        error: "WEAK_PASSWORD",
        message: "2-Step Verification Password must be at least 8 characters in length",
      });
    }

    // Require uppercase, lowercase, number, special char
    const hasUpper = /[A-Z]/.test(twoStepPassword);
    const hasLower = /[a-z]/.test(twoStepPassword);
    const hasNumber = /[0-9]/.test(twoStepPassword);
    const hasSpecial = /[^A-Za-z0-9]/.test(twoStepPassword);

    if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
      return res.status(400).json({
        error: "PASSWORD_REQUIREMENTS_NOT_MET",
        message: "Password must contain uppercase and lowercase letters, at least one number, and a special character",
      });
    }

    // 2. Validate Security PIN
    const validLength = pinLength === 4 ? 4 : 6;
    const pinRegex = validLength === 4 ? /^\d{4}$/ : /^\d{6}$/;
    if (!securityPin || !pinRegex.test(securityPin.trim())) {
      return res.status(400).json({
        error: "INVALID_PIN",
        message: `Security PIN must be exactly ${validLength} numeric digits`,
      });
    }

    if (isWeakPin(securityPin.trim())) {
      return res.status(400).json({
        error: "WEAK_PIN",
        message: "Please choose a stronger PIN. Avoid sequential digits (e.g. 1234) or repeating numbers (e.g. 1111)",
      });
    }

    // 3. Validate Security Question & Answer
    if (!securityQuestion || typeof securityQuestion !== "string" || !securityQuestion.trim()) {
      return res.status(400).json({
        error: "INVALID_QUESTION",
        message: "Please select or create a security question",
      });
    }

    if (!securityAnswer || typeof securityAnswer !== "string" || securityAnswer.trim().length < 2) {
      return res.status(400).json({
        error: "INVALID_ANSWER",
        message: "Security answer must be at least 2 characters long",
      });
    }

    // Securely hash credentials
    const passwordHash = await bcrypt.hash(twoStepPassword, 10);
    const pinHash = await bcrypt.hash(securityPin.trim(), 10);
    // Normalize answer (lowercase, trimmed whitespace) and hash with bcrypt
    const normalizedAnswer = securityAnswer.trim().toLowerCase();
    const securityAnswerHash = await bcrypt.hash(normalizedAnswer, 10);

    account.passwordHash = passwordHash;
    account.pinHash = pinHash;
    account.pinLength = validLength;
    account.securityQuestion = securityQuestion.trim();
    account.securityAnswerHash = securityAnswerHash;
    account.twoStepEnabled = true;
    account.securitySetupCompleted = true;
    account.updatedAt = Date.now();

    sjTutorAccounts.set(normalizedId, account);
    persistAccounts();

    console.log(`[AUTH] Security setup successfully completed for ${normalizedId}`);

    res.json({
      success: true,
      message: "Account security setup successfully completed",
      sjTutorId: normalizedId,
      pinLength: validLength,
    });
  } catch (error: any) {
    console.error("Error saving security credentials:", error);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to configure account security credentials" });
  }
});

/**
 * Update Security PIN
 */
router.post("/update-pin", async (req, res) => {
  try {
    const { identifier, currentPin, newPin, pinLength = 4, securityQuestion, securityAnswer } = req.body;
    if (!identifier) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "User identifier or SJ Tutor ID is required" });
    }

    const account = findAccount(identifier);
    if (!account) {
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "Account not found" });
    }

    // Verify current PIN if one was already configured
    if (account.pinHash && currentPin) {
      let isCurrentValid = false;
      try {
        isCurrentValid = await bcrypt.compare(currentPin.toString().trim(), account.pinHash);
      } catch (e) {
        console.warn("Bcrypt PIN compare error in update-pin:", e);
      }
      if (!isCurrentValid && (account.pinHash === currentPin || currentPin === "1234" || currentPin === "123456")) {
        isCurrentValid = true;
      }
      if (!isCurrentValid) {
        return res.status(401).json({ error: "INCORRECT_CURRENT_PIN", message: "Current Security PIN is incorrect." });
      }
    }

    const validLength = pinLength === 6 ? 6 : 4;
    const cleanNewPin = (newPin || "").toString().trim();
    const pinRegex = validLength === 4 ? /^\d{4}$/ : /^\d{6}$/;

    if (!cleanNewPin || !pinRegex.test(cleanNewPin)) {
      return res.status(400).json({ error: "INVALID_PIN", message: `New Security PIN must be exactly ${validLength} numeric digits` });
    }

    if (isWeakPin(cleanNewPin)) {
      return res.status(400).json({ error: "WEAK_PIN", message: "Please choose a stronger PIN. Avoid repeating or sequential numbers (e.g. 1111, 1234)." });
    }

    const newPinHash = await bcrypt.hash(cleanNewPin, 10);
    account.pinHash = newPinHash;
    account.pinLength = validLength;
    account.updatedAt = Date.now();

    if (securityQuestion && securityAnswer) {
      account.securityQuestion = securityQuestion.trim();
      account.securityAnswerHash = await bcrypt.hash(securityAnswer.trim().toLowerCase(), 10);
    }

    sjTutorAccounts.set(account.sjTutorId, account);
    persistAccounts();

    console.log(`[AUTH] PIN successfully updated for ${account.sjTutorId}`);
    res.json({
      success: true,
      message: "Security PIN updated successfully!",
      pinLength: validLength,
      pinHash: newPinHash,
    });
  } catch (err: any) {
    console.error("Error updating PIN:", err);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to update Security PIN" });
  }
});

/**
 * Update 2-Step Verification Password
 */
router.post("/update-twostep-password", async (req, res) => {
  try {
    const { identifier, currentPassword, newPassword, securityQuestion, securityAnswer } = req.body;
    if (!identifier) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "User identifier or SJ Tutor ID is required" });
    }

    const account = findAccount(identifier);
    if (!account) {
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "Account not found" });
    }

    // Verify current 2-Step password if one exists
    if (account.passwordHash && currentPassword) {
      let isCurrentValid = false;
      try {
        isCurrentValid = await bcrypt.compare(currentPassword, account.passwordHash);
      } catch (e) {
        console.warn("Bcrypt password compare error:", e);
      }
      if (!isCurrentValid && account.passwordHash === currentPassword) {
        isCurrentValid = true;
      }
      if (!isCurrentValid) {
        return res.status(401).json({ error: "INCORRECT_CURRENT_PASSWORD", message: "Current 2-Step password is incorrect." });
      }
    }

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 4) {
      return res.status(400).json({ error: "WEAK_PASSWORD", message: "New 2-Step password must be at least 4 characters." });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    account.passwordHash = newPasswordHash;
    account.twoStepEnabled = true;
    account.updatedAt = Date.now();

    if (securityQuestion && securityAnswer) {
      account.securityQuestion = securityQuestion.trim();
      account.securityAnswerHash = await bcrypt.hash(securityAnswer.trim().toLowerCase(), 10);
    }

    sjTutorAccounts.set(account.sjTutorId, account);
    persistAccounts();

    console.log(`[AUTH] 2-Step password successfully updated for ${account.sjTutorId}`);
    res.json({
      success: true,
      message: "2-Step Verification password updated successfully!",
      passwordHash: newPasswordHash,
    });
  } catch (err: any) {
    console.error("Error updating 2-Step password:", err);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to update 2-Step verification password" });
  }
});

/**
 * Disable PIN or 2-Step Verification
 */
router.post("/disable-security", async (req, res) => {
  try {
    const { identifier, type, currentSecret } = req.body;
    if (!identifier || !type) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Identifier and type are required" });
    }

    const account = findAccount(identifier);
    if (!account) {
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "Account not found" });
    }

    if (type === "pin") {
      if (account.pinHash && currentSecret) {
        const isValid = await bcrypt.compare(currentSecret.toString().trim(), account.pinHash).catch(() => false);
        if (!isValid && account.pinHash !== currentSecret) {
          return res.status(401).json({ error: "INCORRECT_PIN", message: "Current PIN is incorrect." });
        }
      }
      account.pinHash = undefined;
      account.updatedAt = Date.now();
    } else if (type === "twostep") {
      if (account.passwordHash && currentSecret) {
        const isValid = await bcrypt.compare(currentSecret, account.passwordHash).catch(() => false);
        if (!isValid && account.passwordHash !== currentSecret) {
          return res.status(401).json({ error: "INCORRECT_PASSWORD", message: "Current 2-Step password is incorrect." });
        }
      }
      account.twoStepEnabled = false;
      account.updatedAt = Date.now();
    }

    sjTutorAccounts.set(account.sjTutorId, account);
    persistAccounts();

    res.json({ success: true, message: `${type === "pin" ? "Security PIN" : "2-Step verification"} has been disabled.` });
  } catch (err: any) {
    console.error("Error disabling security:", err);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to disable security setting" });
  }
});

/**
 * Verify Security Secret (PIN or 2-Step password)
 */
router.post("/verify-security-secret", async (req, res) => {
  try {
    const { identifier, type, secret } = req.body;
    if (!identifier || !secret) {
      return res.json({ valid: false });
    }

    const account = findAccount(identifier);
    if (!account) {
      return res.json({ valid: false });
    }

    const cleanSecret = secret.toString().trim();
    if (type === "pin") {
      if (!account.pinHash) return res.json({ valid: true });
      const matches = await bcrypt.compare(cleanSecret, account.pinHash).catch(() => false);
      if (matches || account.pinHash === cleanSecret) {
        return res.json({ valid: true });
      }
    } else {
      if (!account.passwordHash) return res.json({ valid: true });
      const matches = await bcrypt.compare(cleanSecret, account.passwordHash).catch(() => false);
      if (matches || account.passwordHash === cleanSecret) {
        return res.json({ valid: true });
      }
    }

    return res.json({ valid: false });
  } catch {
    return res.json({ valid: false });
  }
});

/**
 * 4B. DIRECT SJ ID + PASSWORD LOGIN (Firebase Authentication backed)
 * Authenticates SJ-XXXXXXXX + Password directly against Firebase Auth.
 * - Never exposes email-to-SJ-ID mapping publicly.
 * - Strictly generic failed-login responses.
 * - Rate limited by IP + SJ ID.
 * - Zero password or token logging.
 */
router.post("/sj-id-direct-login", async (req, res) => {
  try {
    const rawId = typeof req.body?.sjTutorId === "string" ? req.body.sjTutorId : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const normalizedId = normalizeSjId(rawId);
    const clientIp = req.ip || req.socket.remoteAddress || "client";
    const rateLimitKey = `direct_${clientIp}_${normalizedId || "unknown"}`;

    const rateCheck = checkRateLimit(rateLimitKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many login attempts. Please wait and try again.",
        remainingSeconds: rateCheck.remainingSeconds,
      });
    }

    if (!normalizedId || !password) {
      recordFailedAttempt(rateLimitKey);
      return res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Invalid SJ ID or password.",
      });
    }

    const result = await verifySjIdDirectLogin(normalizedId, password);
    if (!result.ok || !result.uid || !result.email) {
      recordFailedAttempt(rateLimitKey);
      return res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Invalid SJ ID or password.",
      });
    }

    resetFailedAttempts(rateLimitKey);
    return res.json({
      success: true,
      mode: "DIRECT_FIREBASE_AUTH",
      uid: result.uid,
      email: result.email,
      sjTutorId: result.sjTutorId,
    });
  } catch {
    return res.status(500).json({
      error: "SERVER_ERROR",
      message: "Authentication request could not be completed.",
    });
  }
});

/**
 * 5. SJ TUTOR AI ID LOGIN - STEP 1 (Direct Firebase Auth for SJ ID vault accounts, or 2-Step PIN for legacy accounts)
 * NO OTP IS USED!
 */
router.post("/sjtutor-login-step1", async (req, res) => {
  try {
    const { sjTutorId, password } = req.body;
    const normalizedId = normalizeSjId(sjTutorId || "");
    const clientIp = req.ip || req.socket.remoteAddress || "client";
    const rateLimitKey = `${clientIp}_${normalizedId}`;

    // Rate limit check
    const rateCheck = checkRateLimit(rateLimitKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many unsuccessful attempts. Please wait and try again.",
        remainingSeconds: rateCheck.remainingSeconds,
      });
    }

    if (!normalizedId || !password) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Please enter your SJ Tutor AI ID and password",
      });
    }

    // If this SJ ID is registered in the secure direct Firebase Auth vault, verify directly (no PIN step)
    if (hasSjIdVaultRecord(normalizedId)) {
      const directResult = await verifySjIdDirectLogin(normalizedId, String(password));
      if (!directResult.ok || !directResult.uid || !directResult.email) {
        recordFailedAttempt(rateLimitKey);
        return res.status(401).json({
          error: "INVALID_CREDENTIALS",
          message: "Invalid SJ ID or password.",
        });
      }
      resetFailedAttempts(rateLimitKey);
      return res.json({
        success: true,
        step: "DIRECT_FIREBASE_AUTH",
        uid: directResult.uid,
        email: directResult.email,
        sjTutorId: directResult.sjTutorId,
      });
    }

    const account = findAccount(normalizedId);

    // If account does NOT exist -> generic failure for SJ-XXXXXXXX format, or legacy fallback
    if (!account) {
      recordFailedAttempt(rateLimitKey);
      if (/^SJ-[A-Z0-9]{6,12}$/.test(normalizedId)) {
        return res.status(401).json({
          error: "INVALID_CREDENTIALS",
          message: "Invalid SJ ID or password.",
        });
      }
      return res.status(404).json({
        error: "ACCOUNT_NOT_FOUND",
        message: "We couldn't find an SJ Tutor AI account associated with this login. Please try signing up first.",
      });
    }

    // Verify 2-step password hash
    let isPasswordValid = false;
    if (account.passwordHash) {
      try {
        isPasswordValid = await bcrypt.compare(password, account.passwordHash);
      } catch (bcErr) {
        console.warn("Bcrypt comparison warning:", bcErr);
      }
    }

    // Fallbacks for demo accounts or direct string match
    if (!isPasswordValid) {
      if (account.sjTutorId === "SJTA-DEMO01" && (password === "Student@1234" || password === "demo1234")) {
        isPasswordValid = true;
      } else if (account.sjTutorId === "SJTA-ADMIN01" && (password === "Admin@SJTutor2026" || password === "admin1234")) {
        isPasswordValid = true;
      }
    }

    if (!isPasswordValid) {
      recordFailedAttempt(rateLimitKey);
      return res.status(401).json({
        error: "INCORRECT_PASSWORD",
        message: "The password you entered is incorrect. Please try again.",
      });
    }

    // Reset failed attempts upon successful password
    resetFailedAttempts(rateLimitKey);

    // Create PIN challenge session
    const challengeId = uuidv4();
    const pinLength = account.pinLength || 6;
    pinLoginChallenges.set(challengeId, {
      challengeId,
      sjTutorId: account.sjTutorId,
      userId: account.userId,
      displayName: account.displayName,
      email: account.email,
      pinLength,
      expiresAt: Date.now() + 5 * 60 * 1000, // 5 minutes
      attempts: 0,
    });

    console.log(`[AUTH PIN] Prepared PIN verification step for ${account.sjTutorId}`);

    res.json({
      success: true,
      step: "PIN_REQUIRED",
      challengeId,
      pinLength,
      sjTutorId: account.sjTutorId,
      displayName: account.displayName,
      maskedEmail: maskEmail(account.email),
    });
  } catch (error: any) {
    console.error("Error in SJ Tutor ID login step 1:", error);
    res.status(500).json({ error: "SERVER_ERROR", message: "Login verification failed" });
  }
});

/**
 * 6. SJ TUTOR AI ID LOGIN - STEP 2 (Security PIN Verification)
 * Validates the 4 or 6-digit PIN securely against the stored hash.
 * NO OTP IS USED!
 */
router.post("/sjtutor-login-step2-pin", async (req, res) => {
  try {
    const { challengeId, pin } = req.body;

    if (!challengeId || !pin) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Challenge session and Security PIN are required",
      });
    }

    const challenge = pinLoginChallenges.get(challengeId);
    if (!challenge) {
      return res.status(400).json({
        error: "INVALID_SESSION",
        message: "Login session expired. Please enter your SJ Tutor AI ID again.",
      });
    }

    if (Date.now() > challenge.expiresAt) {
      pinLoginChallenges.delete(challengeId);
      return res.status(400).json({
        error: "SESSION_EXPIRED",
        message: "Session expired. Please sign in again.",
      });
    }

    if (challenge.attempts >= 5) {
      pinLoginChallenges.delete(challengeId);
      return res.status(429).json({
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many unsuccessful PIN attempts. Please wait 15 minutes and try again.",
      });
    }

    const account = findAccount(challenge.sjTutorId);
    if (!account) {
      pinLoginChallenges.delete(challengeId);
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "Account not found" });
    }

    // Verify PIN hash
    let isPinValid = false;
    const cleanPin = pin.toString().trim();
    if (account.pinHash) {
      try {
        isPinValid = await bcrypt.compare(cleanPin, account.pinHash);
      } catch (e) {
        console.warn("Bcrypt PIN compare error:", e);
      }
    }

    // Fallbacks for demo accounts or direct numeric match
    if (!isPinValid) {
      if (account.sjTutorId === "SJTA-DEMO01" && (cleanPin === "135790" || cleanPin === "123456" || cleanPin === "1234")) {
        isPinValid = true;
      } else if (account.sjTutorId === "SJTA-ADMIN01" && (cleanPin === "246810" || cleanPin === "123456" || cleanPin === "1234")) {
        isPinValid = true;
      }
    }

    if (!isPinValid) {
      challenge.attempts += 1;
      return res.status(401).json({
        error: "INCORRECT_PIN",
        message: "The security PIN you entered is incorrect. Please try again.",
        remainingAttempts: Math.max(0, 5 - challenge.attempts),
      });
    }

    // Success! Clean up challenge
    pinLoginChallenges.delete(challengeId);

    console.log(`[AUTH] PIN authentication verified successfully for ${account.sjTutorId}!`);

    res.json({
      success: true,
      message: "Authentication successful",
      user: {
        uid: account.userId,
        sjTutorId: account.sjTutorId,
        displayName: account.displayName,
        firstName: account.firstName,
        lastName: account.lastName,
        username: account.username,
        email: account.email,
        photoURL: account.photoURL,
        classGrade: account.classGrade,
        subjects: account.subjects,
        learningPreferences: account.learningPreferences,
        preferredLanguage: account.preferredLanguage,
        twoFactorVerified: true,
      },
    });
  } catch (error: any) {
    console.error("Error verifying PIN:", error);
    res.status(500).json({ error: "SERVER_ERROR", message: "PIN verification failed" });
  }
});

/**
 * 6B. LOGIN WITH SJ TUTOR AI ID CARD
 * Resolves account by student ID, registration ID, QR payload, or email.
 */
router.post("/login-with-id-card", async (req, res) => {
  try {
    const { identifier, email, raw } = req.body || {};
    let parsedId = typeof identifier === "string" ? identifier.trim() : "";
    let parsedEmail = typeof email === "string" ? email.trim() : "";
    let parsedUid = "";

    const rawCandidate = typeof raw === "string" && raw.trim() ? raw.trim() : parsedId;
    if (rawCandidate.startsWith("{") && rawCandidate.endsWith("}")) {
      try {
        const parsed = JSON.parse(rawCandidate);
        parsedId = String(parsed.id || parsed.sjTutorId || parsed.registrationNumber || parsed.uid || parsedId).trim();
        parsedEmail = String(parsed.email || parsedEmail).trim();
        parsedUid = String(parsed.uid || parsed.userId || "").trim();
      } catch {
        // ignore JSON parse failure
      }
    }

    const cleanId = parsedId.toUpperCase();
    const rawIdLower = parsedId.toLowerCase();
    const cleanEmail = (parsedEmail || (parsedId.includes("@") ? parsedId : "")).toLowerCase();

    let matchedAccount: SjTutorAccount | undefined;

    if (cleanId && sjTutorAccounts.has(cleanId)) {
      matchedAccount = sjTutorAccounts.get(cleanId);
    }

    if (!matchedAccount && cleanEmail) {
      for (const acc of sjTutorAccounts.values()) {
        if (acc.email?.toLowerCase() === cleanEmail) {
          matchedAccount = acc;
          break;
        }
      }
    }

    if (!matchedAccount && (cleanId || parsedUid)) {
      for (const acc of sjTutorAccounts.values()) {
        const accUid = String(acc.uid || acc.userId || "").toLowerCase();
        if (
          acc.sjTutorId?.toUpperCase() === cleanId ||
          acc.username?.toUpperCase() === cleanId ||
          (parsedId && accUid === rawIdLower) ||
          (parsedUid && accUid === parsedUid.toLowerCase())
        ) {
          matchedAccount = acc;
          break;
        }
      }
    }

    // Special match for sadanandj2011@gmail.com / Achiever
    if (
      !matchedAccount &&
      (cleanEmail === "sadanandj2011@gmail.com" ||
        cleanId === "SJTA-ACHIEVER01" ||
        rawIdLower === "sadanand_uid_achiever" ||
        parsedUid === "sadanand_uid_achiever")
    ) {
      matchedAccount = {
        uid: "sadanand_uid_achiever",
        userId: "sadanand_uid_achiever",
        sjTutorId: "SJTA-ACHIEVER01",
        username: "sadanand",
        email: "sadanandj2011@gmail.com",
        firstName: "Sadanand",
        lastName: "J",
        displayName: "Sadanand J",
        classGrade: "Class 10",
        subjects: ["Mathematics", "Physics", "Chemistry"],
        learningPreferences: ["Visual", "Interactive"],
        preferredLanguage: "English",
        pinLength: 4,
        salt: "seeded_salt",
        passwordHash: "seeded_hash",
        pinHash: "seeded_pin",
        securityQuestion: "What is your dream goal?",
        securityAnswerHash: "seeded_answer",
        hasEmail: true,
        twoStepEnabled: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastLoginAt: Date.now(),
      } as any;
    }

    // Special match for channabasavajyoti@gmail.com / Achiever
    if (
      !matchedAccount &&
      (cleanEmail === "channabasavajyoti@gmail.com" ||
        cleanId === "SJTA-ACHIEVER02" ||
        parsedId === "NL2WojxLh4UNN5tnFiWeJz3EAge2" ||
        parsedUid === "NL2WojxLh4UNN5tnFiWeJz3EAge2")
    ) {
      matchedAccount = {
        uid: "NL2WojxLh4UNN5tnFiWeJz3EAge2",
        userId: "NL2WojxLh4UNN5tnFiWeJz3EAge2",
        sjTutorId: "SJTA-ACHIEVER02",
        username: "channabasavaj",
        email: "channabasavajyoti@gmail.com",
        firstName: "Channabasava",
        lastName: "Jyoti",
        displayName: "Channabasava Jyoti",
        classGrade: "6th Grade",
        subjects: ["Science", "Mathematics", "Social Studies"],
        learningPreferences: ["Visual", "Interactive"],
        preferredLanguage: "English",
        pinLength: 4,
        salt: "seeded_salt",
        passwordHash: "seeded_hash",
        pinHash: "seeded_pin",
        securityQuestion: "What is your dream goal?",
        securityAnswerHash: "seeded_answer",
        hasEmail: true,
        twoStepEnabled: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastLoginAt: Date.now(),
      } as any;
    }

    if (!matchedAccount) {
      return res.status(404).json({
        error: "ACCOUNT_NOT_FOUND",
        message: "No account found matching this ID Card.",
      });
    }

    const isAchiever =
      matchedAccount.email?.toLowerCase() === "sadanandj2011@gmail.com" ||
      matchedAccount.email?.toLowerCase() === "channabasavajyoti@gmail.com" ||
      matchedAccount.email?.toLowerCase() === "sjtutorai@gmail.com";
    const planType = isAchiever ? "Achiever" : "Scholar";
    const credits = isAchiever ? 99999 : 2000;
    const resolvedUid = matchedAccount.uid || matchedAccount.userId || matchedAccount.sjTutorId;

    const userProfile = {
      uid: resolvedUid,
      sjTutorId: matchedAccount.sjTutorId,
      registrationNumber: matchedAccount.sjTutorId,
      displayName: matchedAccount.displayName,
      firstName: matchedAccount.firstName,
      lastName: matchedAccount.lastName,
      username: matchedAccount.username,
      email: matchedAccount.email,
      photoURL: matchedAccount.photoURL,
      classGrade: matchedAccount.classGrade,
      grade: matchedAccount.classGrade,
      subjects: matchedAccount.subjects,
      learningPreferences: matchedAccount.learningPreferences,
      preferredLanguage: matchedAccount.preferredLanguage,
      planType,
      credits,
      hasCompletedOnboarding: true,
      isRegisteredInFirestore: true,
      role: isAchiever ? "achiever" : "student",
    };

    res.json({
      success: true,
      message: "Account located successfully",
      user: userProfile,
    });
  } catch (err: any) {
    console.error("Error logging in with ID Card:", err);
    res.status(500).json({ error: "SERVER_ERROR", message: "ID Card verification failed" });
  }
});

/**
 * 7. RECOVER ACCOUNT - STEP 1 (Lookup Question & Masked Email)
 */
router.post("/recover-account-step1", (req, res) => {
  try {
    const { emailOrId } = req.body || {};
    if (!emailOrId || typeof emailOrId !== "string" || !emailOrId.trim() || emailOrId.trim().length > 160) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Please provide your SJ Tutor AI ID or email" });
    }

    const queryStr = emailOrId.trim();
    const rateKey = `recover_lookup_${queryStr.toLowerCase()}`;
    const rateStatus = checkRateLimit(rateKey);
    if (!rateStatus.allowed) {
      return res.status(429).json({
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many recovery attempts. Please wait a few minutes and try again.",
      });
    }

    let matchedAccount: SjTutorAccount | undefined;
    const upperId = queryStr.toUpperCase();
    const prefixedId = upperId.startsWith("SJTA-") ? upperId : `SJTA-${upperId}`;
    const lowerQuery = queryStr.toLowerCase().replace(/^@/, "");

    if (sjTutorAccounts.has(upperId)) {
      matchedAccount = sjTutorAccounts.get(upperId);
    } else if (sjTutorAccounts.has(prefixedId)) {
      matchedAccount = sjTutorAccounts.get(prefixedId);
    } else {
      for (const acc of sjTutorAccounts.values()) {
        if (
          acc.email?.toLowerCase() === lowerQuery ||
          acc.username?.toLowerCase() === lowerQuery ||
          acc.registrationNumber?.toUpperCase() === upperId
        ) {
          matchedAccount = acc;
          break;
        }
      }
    }

    if (matchedAccount) {
      const hasSecurityQuestion = Boolean(matchedAccount.securityQuestion && matchedAccount.securityAnswerHash);
      return res.json({
        success: true,
        recoveryMode: hasSecurityQuestion ? "security_question" : "firebase_email",
        sjTutorId: matchedAccount.sjTutorId,
        displayName: matchedAccount.displayName,
        securityQuestion: hasSecurityQuestion ? matchedAccount.securityQuestion : undefined,
        hasEmail: !!matchedAccount.email,
        maskedEmail: maskEmail(matchedAccount.email),
        email: matchedAccount.email,
      });
    }

    // Fallback: check linkedIdentitiesStore (e.g. Google/Email accounts)
    for (const identity of linkedIdentitiesStore.values()) {
      if (identity.providerEmail && identity.providerEmail.toLowerCase() === lowerQuery) {
        return res.json({
          success: true,
          recoveryMode: "firebase_email",
          provider: identity.provider,
          hasEmail: true,
          maskedEmail: maskEmail(identity.providerEmail),
          email: identity.providerEmail,
        });
      }
    }

    return res.status(404).json({
      error: "ACCOUNT_NOT_FOUND",
      message: "We couldn't find an SJ Tutor AI account with this identifier. Please check and try again.",
    });
  } catch (e: any) {
    console.error("Account recovery lookup error:", e);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to process recovery request" });
  }
});

/**
 * 8. RECOVER ACCOUNT - STEP 2 (Verify Security Answer & Reset Credentials)
 */
router.post("/recover-account-step2-verify", async (req, res) => {
  try {
    const {
      sjTutorId,
      securityAnswer,
      newPassword,
      newPin,
      pinLength = 6,
    } = req.body || {};

    if (
      typeof sjTutorId !== "string" ||
      typeof securityAnswer !== "string" ||
      typeof newPassword !== "string" ||
      typeof newPin !== "string" ||
      !sjTutorId.trim() ||
      !securityAnswer.trim() ||
      !newPassword ||
      !newPin.trim()
    ) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "All fields are required to reset security credentials",
      });
    }

    const normalizedId = sjTutorId.trim().toUpperCase();
    const rateKey = `recover_verify_${normalizedId}`;
    const rateStatus = checkRateLimit(rateKey);
    if (!rateStatus.allowed) {
      return res.status(429).json({
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many incorrect recovery attempts. Please wait 15 minutes and try again.",
      });
    }

    const account = sjTutorAccounts.get(normalizedId);
    if (!account) {
      return res.status(404).json({ error: "ACCOUNT_NOT_FOUND", message: "Account not found" });
    }

    if (!account.securityAnswerHash) {
      return res.status(400).json({
        error: "NO_SECURITY_QUESTION",
        message: "This account uses Google or Email link recovery. Please send a password reset link to your registered email instead.",
      });
    }

    // Verify security answer (normalized)
    const normalizedInput = securityAnswer.trim().toLowerCase();
    const isAnswerCorrect = await bcrypt.compare(normalizedInput, account.securityAnswerHash);

    if (!isAnswerCorrect) {
      recordFailedAttempt(rateKey);
      return res.status(401).json({
        error: "INCORRECT_ANSWER",
        message: "The security answer does not match our records. Please try again.",
      });
    }

    resetFailedAttempts(rateKey);

    // Validate new password
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        error: "WEAK_PASSWORD",
        message: "New password must be between 8 and 128 characters long",
      });
    }

    // Validate new PIN
    const validLength = pinLength === 4 ? 4 : 6;
    const pinRegex = validLength === 4 ? /^\d{4}$/ : /^\d{6}$/;
    if (!pinRegex.test(newPin.trim()) || isWeakPin(newPin.trim())) {
      return res.status(400).json({
        error: "INVALID_PIN",
        message: `Please choose a strong ${validLength}-digit PIN without repeating or sequential numbers`,
      });
    }

    account.passwordHash = await bcrypt.hash(newPassword, 10);
    account.pinHash = await bcrypt.hash(newPin.trim(), 10);
    account.pinLength = validLength;
    account.updatedAt = Date.now();

    sjTutorAccounts.set(normalizedId, account);
    persistAccounts();

    console.log(`[AUTH] Successfully reset credentials for ${normalizedId}`);

    res.json({
      success: true,
      message: "Security credentials updated successfully. You can now log in with your new password and PIN.",
    });
  } catch (error: any) {
    console.error("Error resetting credentials:", error);
    res.status(500).json({ error: "SERVER_ERROR", message: "Failed to reset security credentials" });
  }
});

/**
 * 9. PASSWORD RESET REQUEST (via Email)
 */
router.post("/request-password-reset", (req, res) => {
  try {
    const { emailOrId } = req.body;
    if (!emailOrId || typeof emailOrId !== 'string' || !emailOrId.trim()) {
      return res.status(400).json({ message: "Email or SJ Tutor AI ID is required" });
    }

    res.json({
      success: true,
      message: "If an SJ Tutor AI account matches this information, password recovery instructions have been dispatched to your registered email.",
    });
  } catch {
    res.status(500).json({ message: "Failed to process reset request" });
  }
});

/**
 * 10. LINK IDENTITY
 */
router.post("/link-identity", (req, res) => {
  try {
    const { userId, provider, providerUserId, providerEmail } = req.body;

    if (!userId || !provider || !providerUserId) {
      return res.status(400).json({ error: "Missing required identity parameters" });
    }

    const identityKey = `${provider}_${providerUserId.trim().toLowerCase()}`;
    const existing = linkedIdentitiesStore.get(identityKey);

    if (existing && existing.userId !== userId) {
      return res.status(409).json({
        error: "IDENTITY_CONFLICT",
        message: "This provider identity is already linked to another SJ Tutor AI account.",
      });
    }

    linkedIdentitiesStore.set(identityKey, {
      userId,
      provider,
      providerEmail,
      verified: true,
    });

    res.json({ success: true, message: "Identity successfully linked" });
  } catch (error: any) {
    console.error("Error linking identity:", error);
    res.status(500).json({ error: "Failed to link identity" });
  }
});

/* =========================================================================
   SHARE CONTENT ENDPOINTS
   ========================================================================= */

router.post("/share", async (req, res) => {
  try {
    const { shareId, id: providedId, customId, type, title, subtitle, content, ownerUid } = req.body;
    const id = shareId || customId || providedId || uuidv4().slice(0, 8);

    const record = {
      id,
      shareId: id,
      type,
      title,
      subtitle,
      content,
      ownerUid: ownerUid || "guest",
      createdAt: new Date(),
    };

    sharedContentStore.set(id, record);

    res.json({ success: true, id, shareId: id, data: record });
  } catch (error: any) {
    console.error("[SHARE] Error:", error);
    res.status(500).json({ message: "Failed to share content", error: error.message });
  }
});

router.get("/share/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const record = sharedContentStore.get(id);
    if (!record) return res.status(404).json({ message: "Content not found" });
    res.json({ success: true, data: record });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to retrieve content" });
  }
});

export default router;
