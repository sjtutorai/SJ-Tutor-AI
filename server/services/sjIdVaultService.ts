import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface SjIdVaultRecord {
  sjTutorId: string;
  v: 1;
  salt: string;
  iv: string;
  authTag: string;
  ciphertext: string;
  updatedAt: number;
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const SJ_ID_PATTERN = /^SJ(?:TA)?-[A-Z0-9]{6,12}$/;
const DUMMY_SALT = Buffer.from("00112233445566778899aabbccddeeff", "hex");

const DATA_DIR =
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? "/tmp/sjtutor-auth-data"
    : path.join(process.cwd(), "data");
const VAULT_FILE = path.join(DATA_DIR, "sj_id_vault.json");

const vaultCache = new Map<string, SjIdVaultRecord>();

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (parsed?.projectId && parsed?.apiKey) {
      return {
        projectId: String(parsed.projectId),
        apiKey: String(parsed.apiKey),
        firestoreDatabaseId: parsed.firestoreDatabaseId
          ? String(parsed.firestoreDatabaseId)
          : "(default)",
      };
    }
  } catch {
    // non-fatal
  }
  return null;
}

function loadVaultFromDisk(): void {
  try {
    if (!fs.existsSync(VAULT_FILE)) return;
    const raw = fs.readFileSync(VAULT_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [key, val] of Object.entries(parsed)) {
        const rec = val as SjIdVaultRecord;
        if (
          rec &&
          rec.v === 1 &&
          typeof rec.salt === "string" &&
          typeof rec.iv === "string" &&
          typeof rec.authTag === "string" &&
          typeof rec.ciphertext === "string"
        ) {
          vaultCache.set(key.toUpperCase(), rec);
        }
      }
    }
  } catch {
    // non-fatal
  }
}

function persistVaultToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized: Record<string, SjIdVaultRecord> = {};
    for (const [k, v] of vaultCache.entries()) {
      serialized[k] = v;
    }
    fs.writeFileSync(VAULT_FILE, JSON.stringify(serialized, null, 2), { mode: 0o600 });
  } catch {
    // non-fatal on read-only fs
  }
}

loadVaultFromDisk();

export function normalizeSjId(raw: string): string {
  return String(raw || "").trim().toUpperCase();
}

export function isValidSjIdFormat(sjTutorId: string): boolean {
  return SJ_ID_PATTERN.test(normalizeSjId(sjTutorId));
}

/**
 * Encrypts { email, uid } with AES-256-GCM using a key derived from the user's password via scrypt.
 * Stores ZERO plaintext email and ZERO password or password hash.
 */
export function encryptSjIdVaultRecord(
  sjTutorId: string,
  email: string,
  uid: string,
  password: string
): SjIdVaultRecord {
  const normalizedId = normalizeSjId(sjTutorId);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32, SCRYPT_PARAMS);

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify({
    email: email.trim().toLowerCase(),
    uid: uid.trim(),
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    sjTutorId: normalizedId,
    v: 1,
    salt: salt.toString("hex"),
    iv: iv.toString("hex"),
    authTag: authTag.toString("hex"),
    ciphertext: encrypted.toString("hex"),
    updatedAt: Date.now(),
  };
}

export function decryptSjIdVaultRecord(
  record: SjIdVaultRecord,
  password: string
): { email: string; uid: string } | null {
  try {
    const salt = Buffer.from(record.salt, "hex");
    const iv = Buffer.from(record.iv, "hex");
    const authTag = Buffer.from(record.authTag, "hex");
    const ciphertext = Buffer.from(record.ciphertext, "hex");

    const key = crypto.scryptSync(password, salt, 32, SCRYPT_PARAMS);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted);
    if (
      parsed &&
      typeof parsed.email === "string" &&
      parsed.email.includes("@") &&
      typeof parsed.uid === "string" &&
      parsed.uid.length > 0
    ) {
      return { email: parsed.email.toLowerCase(), uid: parsed.uid };
    }
    return null;
  } catch {
    return null;
  }
}

export function registerSjIdVaultRecord(record: SjIdVaultRecord): void {
  const normalizedId = normalizeSjId(record.sjTutorId);
  vaultCache.set(normalizedId, { ...record, sjTutorId: normalizedId });
  persistVaultToDisk();
}

export function hasSjIdVaultRecord(sjTutorId: string): boolean {
  const normalizedId = normalizeSjId(sjTutorId);
  if (!vaultCache.has(normalizedId)) {
    loadVaultFromDisk();
  }
  return vaultCache.has(normalizedId);
}

async function fetchVaultRecordFromFirestore(
  sjTutorId: string,
  cfg: FirebaseAppletConfig
): Promise<SjIdVaultRecord | null> {
  try {
    const dbId = cfg.firestoreDatabaseId || "(default)";
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/sj_tutor_ids/${encodeURIComponent(
      sjTutorId
    )}?key=${encodeURIComponent(cfg.apiKey)}`;

    const res = await fetch(url);
    if (!res.ok) return null;
    const docData: any = await res.json();
    const vaultMap = docData?.fields?.vault?.mapValue?.fields;
    if (!vaultMap) return null;

    const salt = vaultMap.salt?.stringValue;
    const iv = vaultMap.iv?.stringValue;
    const authTag = vaultMap.authTag?.stringValue;
    const ciphertext = vaultMap.ciphertext?.stringValue;
    if (salt && iv && authTag && ciphertext) {
      return {
        sjTutorId,
        v: 1,
        salt,
        iv,
        authTag,
        ciphertext,
        updatedAt: Number(vaultMap.updatedAt?.integerValue || Date.now()),
      };
    }
  } catch {
    // non-fatal
  }
  return null;
}

export interface SjIdDirectAuthResult {
  ok: boolean;
  uid?: string;
  email?: string;
  sjTutorId?: string;
}

/**
 * Verifies an SJ ID + Password login directly against Firebase Authentication.
 * - Never exposes email-to-SJ-ID mapping publicly.
 * - Performs constant-time dummy scrypt on unknown IDs.
 * - Confirms the password directly against Firebase Auth Identity Toolkit.
 * - Never logs passwords, emails, or tokens.
 */
export async function verifySjIdDirectLogin(
  rawSjTutorId: string,
  password: string
): Promise<SjIdDirectAuthResult> {
  const sjTutorId = normalizeSjId(rawSjTutorId);
  if (!isValidSjIdFormat(sjTutorId) || typeof password !== "string" || password.length === 0) {
    crypto.scryptSync(password || "invalid", DUMMY_SALT, 32, SCRYPT_PARAMS);
    return { ok: false };
  }

  const cfg = loadFirebaseAppletConfig();
  if (!cfg) {
    return { ok: false };
  }

  // Always reload disk if not yet in memory (handles provisioning without restart)
  let record = vaultCache.get(sjTutorId);
  if (!record) {
    loadVaultFromDisk();
    record = vaultCache.get(sjTutorId);
  }
  if (!record) {
    record = (await fetchVaultRecordFromFirestore(sjTutorId, cfg)) || undefined;
    if (record) {
      vaultCache.set(sjTutorId, record);
    }
  }

  if (!record) {
    // Constant-time timing defense so invalid IDs take the same time as valid IDs
    crypto.scryptSync(password, DUMMY_SALT, 32, SCRYPT_PARAMS);
    return { ok: false };
  }

  const decrypted = decryptSjIdVaultRecord(record, password);
  if (!decrypted) {
    return { ok: false };
  }

  // Verify credentials directly against Firebase Authentication
  try {
    const authRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
        cfg.apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: decrypted.email,
          password,
          returnSecureToken: true,
        }),
      }
    );

    if (!authRes.ok) {
      return { ok: false };
    }

    const authJson: any = await authRes.json();
    if (
      !authJson?.localId ||
      authJson.localId !== decrypted.uid ||
      String(authJson.email || "").toLowerCase() !== decrypted.email
    ) {
      return { ok: false };
    }

    return {
      ok: true,
      uid: authJson.localId,
      email: String(authJson.email).toLowerCase(),
      sjTutorId,
    };
  } catch {
    return { ok: false };
  }
}
