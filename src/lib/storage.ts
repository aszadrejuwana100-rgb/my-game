/**
 * Strict per-email isolated storage backed by the update-safe dual persistent
 * secure vault (IndexedDB: DOORS100_PERMANENT_VAULT + localStorage: doors100_vault_v1).
 * Preserves all existing player accounts & progress seamlessly across updates.
 */

import { DEFAULT_SAVE, SaveState } from './gameData';
import { normalizeEmail, sha256Hex } from './ownerAccess';
import {
  getAllVaultAccounts,
  getVaultProgress,
  getVaultSessionEmail,
  normalizeSaveState,
  putVaultAccount,
  putVaultProgress,
  removeVaultAccount,
  setVaultSessionEmail,
} from '../security/secureVault';

export { normalizeEmail, sha256Hex };

export const TOTAL_LEVELS = 1000;

export interface StoredAccount {
  userId?: string;
  email: string;
  passwordHash: string;
  createdAt: number;
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

export function loadAccounts(): Record<string, StoredAccount> {
  const accounts = getAllVaultAccounts();
  const out: Record<string, StoredAccount> = {};
  for (const [email, acc] of Object.entries(accounts)) {
    out[email] = {
      userId: acc.userId,
      email: acc.email,
      passwordHash: acc.passwordHash,
      createdAt: acc.createdAt,
    };
  }
  return out;
}

export function getActiveSessionEmail(): string | null {
  return getVaultSessionEmail();
}

export function setActiveSessionEmail(email: string | null): void {
  setVaultSessionEmail(email);
}

export function createFreshSave(): SaveState {
  return {
    unlocked_level: 1,
    highestUnlockedLevel: 1,
    currentLevel: 1,
    hints_remaining: 3,
    level_stars: {},
    best_times: {},
    achievements: [],
    music_volume: DEFAULT_SAVE.music_volume,
    sfx_volume: DEFAULT_SAVE.sfx_volume,
    bgm_enabled: true,
    sfx_enabled: true,
    difficulty: DEFAULT_SAVE.difficulty,
    show_clue_glints: true,
  };
}

export function loadUserProgress(email: string): SaveState {
  const existing = getVaultProgress(email);
  if (existing) {
    return existing;
  }
  const fresh = createFreshSave();
  return putVaultProgress(email, fresh);
}

export function saveUserProgress(email: string, save: SaveState): void {
  putVaultProgress(email, normalizeSaveState(save));
}

export function resetUserProgress(email: string): SaveState {
  const fresh = createFreshSave();
  return putVaultProgress(email, fresh);
}

export async function registerPlayerAccount(
  rawEmail: string,
  password: string,
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  const accounts = loadAccounts();
  if (accounts[email]) {
    return { ok: false, error: 'This email is already registered. Please sign in instead.' };
  }
  const passwordHash = await sha256Hex(`${password}::${email}::100DOORS_V3`);
  putVaultAccount({ email, passwordHash, createdAt: Date.now() });
  putVaultProgress(email, createFreshSave());
  setVaultSessionEmail(email);
  return { ok: true, email };
}

export async function signInPlayerAccount(
  rawEmail: string,
  password: string,
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const accounts = loadAccounts();
  const existing = accounts[email];
  if (!existing) {
    return { ok: false, error: 'No account found for this email. Create an account first.' };
  }
  const expectedHash = await sha256Hex(`${password}::${email}::100DOORS_V3`);
  if (existing.passwordHash !== expectedHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }
  setVaultSessionEmail(email);
  return { ok: true, email };
}

export interface AccountSummary {
  email: string;
  createdAt: number;
  unlockedLevel: number;
  stars: number;
  badges: number;
  hints: number;
}

export function listRegisteredAccountSummaries(): AccountSummary[] {
  const accounts = loadAccounts();
  return Object.values(accounts)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((acc) => {
      const save = loadUserProgress(acc.email);
      const stars = Object.values(save.level_stars).reduce((s, n) => s + n, 0);
      return {
        email: acc.email,
        createdAt: acc.createdAt,
        unlockedLevel: save.highestUnlockedLevel || save.unlocked_level,
        stars,
        badges: save.achievements.length,
        hints: save.hints_remaining,
      };
    });
}

export function deleteLocalAccount(email: string): void {
  removeVaultAccount(email);
}
