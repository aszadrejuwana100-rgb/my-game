/**
 * Strict per-email isolated local storage, one-account-per-email auth,
 * and SHA-256 hashed single-owner verification for 100-DOORS-ESCAPE.
 */

import { DEFAULT_SAVE, SaveState } from './gameData';

export const OWNER_EMAIL = 'aszadrejuwana100@gmail.com';
// SHA-256 hash of default owner secret key (never stored as plain text)
const DEFAULT_OWNER_KEY_HASH = '8ec4eab8209ee5cf9fa27a8912b001062ff1eeebb8db75d526a283c2aa4aa22f';

const ACCOUNTS_KEY = 'doors_escape_accounts_v3';
const SESSION_KEY = 'doors_escape_session_v3';
const OWNER_KEY_HASH_STORAGE = 'doors_escape_owner_key_hash_v3';
const PROGRESS_PREFIX = 'doors_escape_progress_';

export interface StoredAccount {
  email: string;
  passwordHash: string;
  createdAt: number;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
}

export function progressKeyForEmail(email: string): string {
  return `${PROGRESS_PREFIX}${normalizeEmail(email)}`;
}

/**
 * Pure-JS SHA-256 fallback so hashing works identically in WebViews
 * where window.crypto.subtle is unavailable (e.g., non-secure origins).
 */
function sha256Fallback(message: string): string {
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

export async function sha256Hex(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256Fallback(input);
    }
  }
  return sha256Fallback(input);
}

export function loadAccounts(): Record<string, StoredAccount> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredAccount>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, StoredAccount>): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

export function getActiveSessionEmail(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const email = normalizeEmail(raw);
    const accounts = loadAccounts();
    return accounts[email] ? email : null;
  } catch {
    return null;
  }
}

export function setActiveSessionEmail(email: string | null): void {
  try {
    if (!email) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, normalizeEmail(email));
    }
  } catch {
    // ignore
  }
}

export function createFreshSave(): SaveState {
  return {
    unlocked_level: 1,
    hints_remaining: 3,
    level_stars: {},
    best_times: {},
    achievements: [],
    music_volume: DEFAULT_SAVE.music_volume,
    sfx_volume: DEFAULT_SAVE.sfx_volume,
    difficulty: DEFAULT_SAVE.difficulty,
    show_clue_glints: true,
  };
}

export function loadUserProgress(email: string): SaveState {
  const key = progressKeyForEmail(email);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const fresh = createFreshSave();
      localStorage.setItem(key, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return {
      ...createFreshSave(),
      ...parsed,
      level_stars: parsed.level_stars && typeof parsed.level_stars === 'object' ? parsed.level_stars : {},
      best_times: parsed.best_times && typeof parsed.best_times === 'object' ? parsed.best_times : {},
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    };
  } catch {
    return createFreshSave();
  }
}

export function saveUserProgress(email: string, save: SaveState): void {
  try {
    localStorage.setItem(progressKeyForEmail(email), JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

export function resetUserProgress(email: string): SaveState {
  const fresh = createFreshSave();
  saveUserProgress(email, fresh);
  return fresh;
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
  accounts[email] = { email, passwordHash, createdAt: Date.now() };
  saveAccounts(accounts);
  // Guarantee brand-new isolated save: Door 01, 0/15 stars, 0 badges, 3 hints
  saveUserProgress(email, createFreshSave());
  setActiveSessionEmail(email);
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
  setActiveSessionEmail(email);
  return { ok: true, email };
}

export function isAuthorizedOwnerEmail(rawEmail: string): boolean {
  return normalizeEmail(rawEmail) === OWNER_EMAIL;
}

function getStoredOwnerKeyHash(): string {
  try {
    return localStorage.getItem(OWNER_KEY_HASH_STORAGE) || DEFAULT_OWNER_KEY_HASH;
  } catch {
    return DEFAULT_OWNER_KEY_HASH;
  }
}

export async function verifyOwnerCredentials(
  rawEmail: string,
  rawKey: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = normalizeEmail(rawEmail);
  if (email !== OWNER_EMAIL) {
    return { ok: false, error: 'Access Denied: Unauthorized Email' };
  }
  const key = rawKey.trim();
  if (!key) {
    return { ok: false, error: 'Please enter the Secret Owner Key.' };
  }
  const candidateHash = await sha256Hex(key);
  if (candidateHash !== getStoredOwnerKeyHash()) {
    return { ok: false, error: 'Invalid Secret Owner Key.' };
  }
  return { ok: true };
}

export async function updateOwnerSecretKey(newKey: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = newKey.trim();
  if (trimmed.length < 6) {
    return { ok: false, error: 'New Owner Key must be at least 6 characters.' };
  }
  const hash = await sha256Hex(trimmed);
  try {
    localStorage.setItem(OWNER_KEY_HASH_STORAGE, hash);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not save new key to local storage.' };
  }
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
        unlockedLevel: save.unlocked_level,
        stars,
        badges: save.achievements.length,
        hints: save.hints_remaining,
      };
    });
}

export function deleteLocalAccount(email: string): void {
  const normalized = normalizeEmail(email);
  const accounts = loadAccounts();
  delete accounts[normalized];
  saveAccounts(accounts);
  try {
    localStorage.removeItem(progressKeyForEmail(normalized));
  } catch {
    // ignore
  }
  if (getActiveSessionEmail() === normalized) {
    setActiveSessionEmail(null);
  }
}
