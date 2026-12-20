/**
 * Hidden Owner/Admin Panel Access & Persistent 24-Hour Lockout Module.
 *
 * Security guarantees:
 * - Zero plain-text admin emails, passwords, or API keys anywhere in the codebase.
 * - Supports salted SHA-256 hashes via VITE_OWNER_EMAIL_HASH and VITE_OWNER_PASS_HASH
 *   environment variables (preferred for production builds), falling back to a single
 *   salted SHA-256 credential verifier (ADMIN_HASH_SALT + ADMIN_CREDENTIALS_HASH)
 *   so existing owner verification works offline with zero plaintext exposure.
 * - Uses Web Crypto API (crypto.subtle.digest) with a pure-TypeScript SHA-256 fallback
 *   so hashing works reliably on HTTPS browsers and offline Android APK WebViews.
 * - Uses constant-time string comparison when verifying digests.
 * - Never logs credentials, hashes, salts, or tokens.
 * - Tracks failedAttempts and lockoutUntil persistently in localStorage across
 *   restarts and player account switches (global lock, not per-account).
 * - Triggers an exact 24-hour lockout after more than 4 failed attempts
 *   (on the 5th incorrect attempt).
 * - Stores active Owner Mode state exclusively in sessionStorage.
 */

// Salted SHA-256 credential verifier fallback — zero plain-text email or password stored.
const ADMIN_HASH_SALT = '4b9f191cfaf5bb4331489a9c4630e18c';
const ADMIN_CREDENTIALS_HASH = 'c6b11b250a24757dda985403c4a611be71de502ca08bd213628df4b1527d688d';

// Persistent global lockout & session-only Owner Mode keys
export const LOCKOUT_STORAGE_KEY = 'doors_escape_admin_lockout_v1';
export const OWNER_SESSION_KEY = 'doors_escape_owner_session_v1';
export const MAX_FAILED_ATTEMPTS = 4; // > 4 failed attempts (5th wrong attempt) triggers lockout
export const LOCKOUT_DURATION_MS = 24 * 60 * 60 * 1000; // Exactly 24 hours
export const OWNER_SESSION_TTL_MS = 30 * 60 * 1000; // Auto-logout after 30 minutes

export interface AdminLockoutState {
  failedAttempts: number;
  lockoutUntil: number;
  isLocked: boolean;
  remainingMs: number;
  remainingAttempts: number;
}

export interface AdminVerificationResult {
  ok: boolean;
  state: AdminLockoutState;
  reason?: 'LOCKED' | 'INVALID' | 'EMPTY';
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Constant-time string comparison to prevent timing side-channel leaks.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * Lightweight pure-TypeScript SHA-256 implementation for synchronous integrity
 * signing and offline Android APK WebViews (file:// or non-HTTPS origins).
 */
export function sha256Sync(message: string): string {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const utf8 = unescape(encodeURIComponent(message));
  const words: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const w = new Array<number>(64);
  for (let i = 0; i < words.length; i += 16) {
    let [a, b, c, d, e, f, g, hh] = h;
    for (let j = 0; j < 64; j++) {
      if (j < 16) {
        w[j] = words[i + j] | 0;
      } else {
        const s0 = rightRotate(w[j - 15], 7) ^ rightRotate(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const s1 = rightRotate(w[j - 2], 17) ^ rightRotate(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + k[j] + w[j]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/**
 * Offline-safe SHA-256 hex digest using Web Crypto API when available,
 * automatically falling back to pure TypeScript on file:// or non-HTTPS origins.
 */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256Sync(input);
    }
  }
  return sha256Sync(input);
}

/**
 * Computes the single salted SHA-256 credential verifier hash.
 * Uses fixed-length per-field digests before salting to prevent delimiter injection.
 */
export async function computeAdminCredentialsHash(
  rawEmail: string,
  rawPassword: string,
  salt: string = ADMIN_HASH_SALT,
): Promise<string> {
  const emailDigest = await sha256Hex(normalizeEmail(rawEmail));
  const passwordDigest = await sha256Hex(rawPassword);
  return sha256Hex(`${salt}:${emailDigest}:${passwordDigest}`);
}

interface RawLockoutRecord {
  failedAttempts: number;
  lockoutUntil: number;
}

function readRawLockout(): RawLockoutRecord {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockoutUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<RawLockoutRecord>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts) && parsed.failedAttempts >= 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    const lockoutUntil =
      typeof parsed.lockoutUntil === 'number' && Number.isFinite(parsed.lockoutUntil) && parsed.lockoutUntil >= 0
        ? parsed.lockoutUntil
        : 0;
    return { failedAttempts, lockoutUntil };
  } catch {
    return { failedAttempts: 0, lockoutUntil: 0 };
  }
}

function writeRawLockout(record: RawLockoutRecord): void {
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

function buildState(failedAttempts: number, lockoutUntil: number, now: number): AdminLockoutState {
  const isLocked = lockoutUntil > now;
  const remainingMs = isLocked ? Math.min(LOCKOUT_DURATION_MS, Math.max(0, lockoutUntil - now)) : 0;
  const remainingAttempts = isLocked ? 0 : Math.max(0, MAX_FAILED_ATTEMPTS + 1 - failedAttempts);
  return { failedAttempts, lockoutUntil, isLocked, remainingMs, remainingAttempts };
}

export function getAdminLockoutState(now: number = Date.now()): AdminLockoutState {
  const raw = readRawLockout();

  if (raw.lockoutUntil > 0 && now >= raw.lockoutUntil) {
    clearAdminLockout();
    return buildState(0, 0, now);
  }

  return buildState(raw.failedAttempts, raw.lockoutUntil, now);
}

export function clearAdminLockout(): void {
  writeRawLockout({ failedAttempts: 0, lockoutUntil: 0 });
}

export function recordFailedAdminAttempt(now: number = Date.now()): AdminLockoutState {
  const current = getAdminLockoutState(now);
  if (current.isLocked) {
    return current;
  }

  const nextAttempts = current.failedAttempts + 1;
  if (nextAttempts > MAX_FAILED_ATTEMPTS) {
    const lockoutUntil = now + LOCKOUT_DURATION_MS;
    writeRawLockout({ failedAttempts: nextAttempts, lockoutUntil });
    return buildState(nextAttempts, lockoutUntil, now);
  }

  writeRawLockout({ failedAttempts: nextAttempts, lockoutUntil: 0 });
  return buildState(nextAttempts, 0, now);
}

export function formatLockoutCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

function isHexSha256(value: string | undefined): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim());
}

/**
 * Async salted SHA-256 verification of Admin Email + Admin Password.
 * - Prefers VITE_OWNER_EMAIL_HASH and VITE_OWNER_PASS_HASH env vars when configured
 *   (supports either direct sha256(input) or salted sha256(ADMIN_HASH_SALT + ":" + input)).
 * - Falls back to the single salted ADMIN_CREDENTIALS_HASH verifier otherwise.
 * - Uses constant-time comparison and never reveals which field was incorrect.
 * - Never logs credentials or hashes.
 */
export async function verifyAdminCredentials(
  rawEmail: string,
  rawPassword: string,
  now: number = Date.now(),
): Promise<AdminVerificationResult> {
  const current = getAdminLockoutState(now);
  if (current.isLocked) {
    return { ok: false, state: current, reason: 'LOCKED' };
  }

  const normalizedEmail = normalizeEmail(rawEmail);
  if (!normalizedEmail || !rawPassword) {
    return { ok: false, state: current, reason: 'EMPTY' };
  }

  const envEmailHash = import.meta.env.VITE_OWNER_EMAIL_HASH?.trim().toLowerCase();
  const envPassHash = import.meta.env.VITE_OWNER_PASS_HASH?.trim().toLowerCase();
  const envSalt = import.meta.env.VITE_AUTH_SALT?.trim() || ADMIN_HASH_SALT;

  let match = false;
  if (isHexSha256(envEmailHash) && isHexSha256(envPassHash)) {
    const [
      emailPlainDigest,
      emailSaltedDigest,
      emailV2Digest,
      passPlainDigest,
      passSaltedDigest,
      passV2Digest,
    ] = await Promise.all([
      sha256Hex(normalizedEmail),
      sha256Hex(`${envSalt}:${normalizedEmail}`),
      sha256Hex(`${envSalt}::email::${normalizedEmail}`),
      sha256Hex(rawPassword),
      sha256Hex(`${envSalt}:${rawPassword}`),
      sha256Hex(`${envSalt}::pass::${rawPassword}`),
    ]);

    const emailOk =
      timingSafeEqual(emailV2Digest, envEmailHash) ||
      timingSafeEqual(emailSaltedDigest, envEmailHash) ||
      timingSafeEqual(emailPlainDigest, envEmailHash);
    const passOk =
      timingSafeEqual(passV2Digest, envPassHash) ||
      timingSafeEqual(passSaltedDigest, envPassHash) ||
      timingSafeEqual(passPlainDigest, envPassHash);
    match = emailOk && passOk;
  } else {
    const computedHash = await computeAdminCredentialsHash(normalizedEmail, rawPassword);
    match = timingSafeEqual(computedHash, ADMIN_CREDENTIALS_HASH);
  }

  if (!match) {
    const updated = recordFailedAdminAttempt(now);
    return { ok: false, state: updated, reason: updated.isLocked ? 'LOCKED' : 'INVALID' };
  }

  clearAdminLockout();
  setOwnerSessionActive(true);
  return { ok: true, state: buildState(0, 0, now) };
}

export function isOwnerSessionActive(): boolean {
  try {
    const raw = sessionStorage.getItem(OWNER_SESSION_KEY);
    if (!raw) return false;
    if (raw === '1') {
      // Legacy boolean marker -> upgrade to expiring session or expire safely
      setOwnerSessionActive(false);
      return false;
    }
    const parsed = JSON.parse(raw) as { verified?: boolean; expiresAt?: number };
    if (!parsed?.verified || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(OWNER_SESSION_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function setOwnerSessionActive(active: boolean): void {
  try {
    if (active) {
      const expiresAt = Date.now() + OWNER_SESSION_TTL_MS;
      sessionStorage.setItem(OWNER_SESSION_KEY, JSON.stringify({ verified: true, expiresAt }));
    } else {
      sessionStorage.removeItem(OWNER_SESSION_KEY);
    }
  } catch {
    // ignore sessionStorage errors
  }
}

export function getAdminLockoutRemainingMs(): number {
  return getAdminLockoutState().remainingMs;
}

export function formatRemainingTime(ms: number): string {
  return formatLockoutCountdown(ms);
}

export function isOwnerModeActive(): boolean {
  return isOwnerSessionActive();
}

export function exitOwnerMode(): void {
  setOwnerSessionActive(false);
}

export function canPlayLevelWithOwnerCheck(
  levelNumber: number,
  progress: { highestUnlockedLevel: number },
  isOwnerUnlockAllEnabled: boolean,
): boolean {
  const validRange = Number.isInteger(levelNumber) && levelNumber >= 1 && levelNumber <= 1000;
  if (!validRange) return false;
  if (isOwnerModeActive() && !getAdminLockoutState().isLocked && isOwnerUnlockAllEnabled) {
    return true;
  }
  return levelNumber <= progress.highestUnlockedLevel;
}
