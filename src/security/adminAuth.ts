/**
 * Salted SHA-256 Owner Authentication Module with:
 * - Build-time env var support (VITE_OWNER_EMAIL_HASH, VITE_OWNER_PASS_HASH, VITE_AUTH_SALT)
 * - Automatic offline-safe SHA-256 fallback (works in HTTPS browsers & APK WebViews)
 * - Constant-time comparison
 * - Persistent 24-hour localStorage lockout after > 4 failed attempts (5th wrong try)
 * - Session-only Owner Mode with automatic 30-minute expiration (TTL)
 */

import {
  clearAdminLockout,
  exitOwnerMode,
  getAdminLockoutRemainingMs,
  getAdminLockoutState,
  isOwnerSessionActive as isCoreOwnerSessionActive,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  normalizeEmail,
  OWNER_SESSION_TTL_MS,
  setOwnerSessionActive,
  sha256Hex,
  timingSafeEqual,
  verifyAdminCredentials,
} from '../lib/ownerAccess';

export const SESSION_TTL_MS = OWNER_SESSION_TTL_MS; // Auto-logout after 30 minutes

export interface LockState {
  failedAttempts: number;
  lockedUntil: number | null;
}

const OWNER_EMAIL_HASH = (import.meta.env.VITE_OWNER_EMAIL_HASH || '').trim().toLowerCase();
const OWNER_PASS_HASH = (import.meta.env.VITE_OWNER_PASS_HASH || '').trim().toLowerCase();
const AUTH_SALT = (import.meta.env.VITE_AUTH_SALT || '').trim();

export function getLockState(): LockState {
  const state = getAdminLockoutState();
  return {
    failedAttempts: state.failedAttempts,
    lockedUntil: state.lockoutUntil > 0 ? state.lockoutUntil : null,
  };
}

export function getRemainingLockMs(): number {
  return getAdminLockoutRemainingMs();
}

export async function verifyOwnerCredentials(
  email: string,
  password: string,
): Promise<{ success: boolean; error?: string; lockedUntil?: number }> {
  // If explicit VITE_AUTH_SALT + env hashes are both provided, verify with the
  // ::email:: / ::pass:: salted format first; otherwise delegate to ownerAccess.
  if (AUTH_SALT && OWNER_EMAIL_HASH && OWNER_PASS_HASH) {
    const remaining = getRemainingLockMs();
    if (remaining > 0) {
      return {
        success: false,
        error: 'Access temporarily locked due to too many failed attempts.',
        lockedUntil: Date.now() + remaining,
      };
    }

    const normalizedEmail = normalizeEmail(email);
    const [emailHash, passHash] = await Promise.all([
      sha256Hex(`${AUTH_SALT}::email::${normalizedEmail}`),
      sha256Hex(`${AUTH_SALT}::pass::${password}`),
    ]);

    if (timingSafeEqual(emailHash, OWNER_EMAIL_HASH) && timingSafeEqual(passHash, OWNER_PASS_HASH)) {
      clearAdminLockout();
      setOwnerSessionActive(true);
      return { success: true };
    }
  }

  const result = await verifyAdminCredentials(email, password);
  if (result.ok) {
    return { success: true };
  }
  if (result.reason === 'LOCKED') {
    return {
      success: false,
      error:
        result.state.failedAttempts > MAX_FAILED_ATTEMPTS
          ? 'Too many failed attempts. Locked for 24 hours.'
          : 'Access temporarily locked due to too many failed attempts.',
      lockedUntil: result.state.lockoutUntil || Date.now() + LOCKOUT_DURATION_MS,
    };
  }
  if (result.reason === 'EMPTY') {
    return { success: false, error: 'Please enter both Admin Email and Admin Password.' };
  }
  return {
    success: false,
    error: `Invalid credentials. Attempts left: ${result.state.remainingAttempts}`,
  };
}

export function isOwnerSessionActive(): boolean {
  return isCoreOwnerSessionActive();
}

export function logoutOwner(): void {
  exitOwnerMode();
}
