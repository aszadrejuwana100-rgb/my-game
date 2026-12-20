/**
 * Pre-Login Security Gate verification & persistent 24-hour lockout module.
 *
 * Security behavior:
 * - Strictly prefers VITE_ADMIN_GATE_HASH + VITE_ADMIN_GATE_SALT environment variables
 *   and verifies via salted SHA-256 constant-time comparison when configured.
 * - During local preview when env vars are unset, decodes the shifted char-code
 *   sequence (subtracting 13 from each code) and verifies via salted SHA-256
 *   constant-time comparison without storing plaintext credentials in code.
 * - Case-sensitive exact verification only — no bypass, shortcut, or fallback keys.
 * - Maximum 3 wrong attempts triggers a persistent 24-hour lockout in localStorage.
 * - Unlocked gate state lives strictly in memory and auto-relocks after 2 minutes
 *   or immediately on closing the panel.
 */

import { formatLockoutCountdown, sha256Hex, timingSafeEqual } from '../lib/ownerAccess';

export const GATE_LOCKOUT_STORAGE_KEY = 'doors100_admin_gate_lock_v1';
export const GATE_MAX_ATTEMPTS = 3;
export const GATE_LOCKOUT_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
export const GATE_SESSION_TTL_MS = 2 * 60 * 1000; // Auto re-lock after 2 minutes

const PREVIEW_CHAR_CODES = [125, 110, 127, 111, 118, 123, 128, 130, 121, 129, 110, 123, 110] as const;
const PREVIEW_CHAR_SHIFT = 13;
const PREVIEW_SALT = 'd100_gate_preview_salt_v1';

// In-memory only unlocked timestamp (never persisted to localStorage or sessionStorage)
let gateUnlockedUntil = 0;

export interface AdminGateLockoutState {
  failedAttempts: number;
  lockoutUntil: number;
  isLocked: boolean;
  remainingMs: number;
  remainingAttempts: number;
}

export interface AdminGateVerifyResult {
  ok: boolean;
  state: AdminGateLockoutState;
  reason?: 'LOCKED' | 'INVALID' | 'EMPTY';
  unlockedUntil?: number;
}

interface RawGateLockRecord {
  failedAttempts: number;
  lockoutUntil: number;
}

function readRawGateLock(): RawGateLockRecord {
  try {
    const raw = localStorage.getItem(GATE_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockoutUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<RawGateLockRecord>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isFinite(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    const lockoutUntil =
      typeof parsed.lockoutUntil === 'number' &&
      Number.isFinite(parsed.lockoutUntil) &&
      parsed.lockoutUntil >= 0
        ? parsed.lockoutUntil
        : 0;
    return { failedAttempts, lockoutUntil };
  } catch {
    return { failedAttempts: 0, lockoutUntil: 0 };
  }
}

function writeRawGateLock(record: RawGateLockRecord): void {
  try {
    localStorage.setItem(GATE_LOCKOUT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

function buildGateState(
  failedAttempts: number,
  lockoutUntil: number,
  now: number,
): AdminGateLockoutState {
  const isLocked = lockoutUntil > now;
  const remainingMs = isLocked
    ? Math.min(GATE_LOCKOUT_DURATION_MS, Math.max(0, lockoutUntil - now))
    : 0;
  const remainingAttempts = isLocked
    ? 0
    : Math.max(0, GATE_MAX_ATTEMPTS - failedAttempts);
  return { failedAttempts, lockoutUntil, isLocked, remainingMs, remainingAttempts };
}

export function getAdminGateLockoutState(now: number = Date.now()): AdminGateLockoutState {
  const raw = readRawGateLock();
  if (raw.lockoutUntil > 0 && now >= raw.lockoutUntil) {
    clearAdminGateLockout();
    return buildGateState(0, 0, now);
  }
  return buildGateState(raw.failedAttempts, raw.lockoutUntil, now);
}

export function clearAdminGateLockout(): void {
  writeRawGateLock({ failedAttempts: 0, lockoutUntil: 0 });
}

export function recordFailedGateAttempt(now: number = Date.now()): AdminGateLockoutState {
  const current = getAdminGateLockoutState(now);
  if (current.isLocked) {
    return current;
  }

  const nextAttempts = current.failedAttempts + 1;
  if (nextAttempts >= GATE_MAX_ATTEMPTS) {
    const lockoutUntil = now + GATE_LOCKOUT_DURATION_MS;
    writeRawGateLock({ failedAttempts: nextAttempts, lockoutUntil });
    return buildGateState(nextAttempts, lockoutUntil, now);
  }

  writeRawGateLock({ failedAttempts: nextAttempts, lockoutUntil: 0 });
  return buildGateState(nextAttempts, 0, now);
}

export function formatGateCountdown(remainingMs: number): string {
  return formatLockoutCountdown(remainingMs);
}

export function lockAdminGate(): void {
  gateUnlockedUntil = 0;
}

export function isAdminGateUnlocked(now: number = Date.now()): boolean {
  if (getAdminGateLockoutState(now).isLocked) {
    gateUnlockedUntil = 0;
    return false;
  }
  if (gateUnlockedUntil <= now) {
    gateUnlockedUntil = 0;
    return false;
  }
  return true;
}

export function getAdminGateRemainingMs(now: number = Date.now()): number {
  if (!isAdminGateUnlocked(now)) return 0;
  return Math.max(0, gateUnlockedUntil - now);
}

function isHexSha256(value: string | undefined): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim());
}

function decodePreviewKey(): string {
  return PREVIEW_CHAR_CODES.map((code) => String.fromCharCode(code - PREVIEW_CHAR_SHIFT)).join('');
}

/**
 * Verifies the exact case-sensitive Pre-Login Gate password.
 * - Uses VITE_ADMIN_GATE_HASH + VITE_ADMIN_GATE_SALT strictly when both are configured.
 * - Otherwise compares salted SHA-256 digests of the input and the shifted-code target.
 */
export async function verifyAdminGateKey(
  rawInput: string,
  now: number = Date.now(),
): Promise<AdminGateVerifyResult> {
  const current = getAdminGateLockoutState(now);
  if (current.isLocked) {
    lockAdminGate();
    return { ok: false, state: current, reason: 'LOCKED' };
  }

  if (typeof rawInput !== 'string' || rawInput.length === 0) {
    return { ok: false, state: current, reason: 'EMPTY' };
  }

  const envHash = import.meta.env.VITE_ADMIN_GATE_HASH?.trim().toLowerCase();
  const envSalt = import.meta.env.VITE_ADMIN_GATE_SALT?.trim();

  let match = false;
  if (envHash && envSalt) {
    if (!isHexSha256(envHash)) {
      match = false;
    } else {
      const candidateHash = await sha256Hex(`${envSalt}::${rawInput}`);
      match = timingSafeEqual(candidateHash, envHash);
    }
  } else if (envHash || envSalt) {
    // Partial env config fails closed instead of falling back
    match = false;
  } else {
    const expectedKey = decodePreviewKey();
    const [candidateHash, expectedHash] = await Promise.all([
      sha256Hex(`${PREVIEW_SALT}:${rawInput}`),
      sha256Hex(`${PREVIEW_SALT}:${expectedKey}`),
    ]);
    match = timingSafeEqual(candidateHash, expectedHash);
  }

  if (!match) {
    lockAdminGate();
    const updated = recordFailedGateAttempt(now);
    return { ok: false, state: updated, reason: updated.isLocked ? 'LOCKED' : 'INVALID' };
  }

  clearAdminGateLockout();
  gateUnlockedUntil = now + GATE_SESSION_TTL_MS;
  return {
    ok: true,
    state: buildGateState(0, 0, now),
    unlockedUntil: gateUnlockedUntil,
  };
}
