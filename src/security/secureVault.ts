/**
 * Update-Safe Dual Persistent Storage, Anti-Tamper Integrity Signing,
 * Schema Migration, and Encrypted Account Backup/Restore Vault.
 *
 * Guarantees:
 * - Permanent IndexedDB database: DOORS100_PERMANENT_VAULT
 * - Mirrored localStorage key:    doors100_vault_v1
 * - Every account profile, progress record, and vault snapshot is signed with
 *   a device-bound salted SHA-256 integrity checksum.
 * - If localStorage is cleared by the OS/WebView, accounts and progress are
 *   automatically restored from IndexedDB on startup.
 * - If localStorage or IndexedDB is manually tampered with, the tampered copy
 *   is rejected and restored from the last verified signed state.
 * - Legacy v3 keys are non-destructively imported so existing player accounts
 *   and progress are preserved seamlessly across updates.
 * - Backup & Restore codes use PBKDF2 (100k iterations, SHA-256) + AES-256-GCM.
 */

import { DEFAULT_SAVE, SaveState } from '../lib/gameData';
import { normalizeEmail, sha256Sync, timingSafeEqual } from '../lib/ownerAccess';

export const VAULT_DB_NAME = 'DOORS100_PERMANENT_VAULT';
export const VAULT_DB_VERSION = 1;
export const VAULT_STORE_NAME = 'vault_records';
export const VAULT_PRIMARY_KEY = 'master_vault';
export const VAULT_LAST_VERIFIED_KEY = 'last_verified_vault';
export const VAULT_SALT_IDB_KEY = 'device_salt';

export const VAULT_LOCAL_KEY = 'doors100_vault_v1';
export const VAULT_SALT_LOCAL_KEY = 'doors100_device_salt_v1';
export const CURRENT_SCHEMA_VERSION = 1;
export const MAX_TOTAL_LEVELS = 1000;

// Legacy keys (read-only migration; never cleared or deleted on update)
const LEGACY_ACCOUNTS_KEY = 'doors_escape_accounts_v3';
const LEGACY_SESSION_KEY = 'doors_escape_session_v3';
const LEGACY_PROGRESS_PREFIX = 'doors_escape_progress_';

const BACKUP_CODE_PREFIX = 'DOORS100-BK1:';
const PBKDF2_ITERATIONS = 100_000;

export interface VaultAccountData {
  userId: string;
  email: string;
  passwordHash: string;
  createdAt: number;
  updatedAt: number;
  schemaVersion: number;
}

export interface SignedRecord<T> {
  data: T;
  signature: string;
  signedAt: number;
}

export interface SecureVaultSnapshot {
  schemaVersion: number;
  updatedAt: number;
  activeSessionEmail: string | null;
  accounts: Record<string, SignedRecord<VaultAccountData>>;
  progress: Record<string, SignedRecord<SaveState>>;
  snapshotSignature: string;
}

export interface VaultInitReport {
  source: 'indexeddb' | 'localstorage' | 'last_verified' | 'legacy_migrated' | 'fresh';
  restoredFromTamper: boolean;
  restoredFromClearedLocal: boolean;
  migratedLegacyCount: number;
  accountCount: number;
}

// Production-safe debug logger (strictly silent in production builds)
export function safeDebugLog(..._args: unknown[]): void {
  // Intentionally no-op in production; never emit credentials, hashes, or tokens
  if (!import.meta.env.PROD) {
    // Keep dev logs clean and free of sensitive values
  }
}

/**
 * Routes any external API request through VITE_API_PROXY_URL so no API key
 * is ever bundled inside the frontend or APK.
 */
export function buildProxyApiUrl(endpoint: string): string {
  const base = import.meta.env.VITE_API_PROXY_URL?.trim();
  if (!base) {
    throw new Error('External API proxy is not configured (VITE_API_PROXY_URL).');
  }
  const parsedBase = new URL(base);
  if (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') {
    throw new Error('API proxy URL must use http or https protocol.');
  }
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${cleanBase}${cleanPath}`;
}

/**
 * Deterministic JSON serialization so key ordering changes never invalidate
 * SHA-256 integrity signatures.
 */
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

function generateSecureHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateUserId(email: string): string {
  const hashPart = sha256Sync(`uid:${normalizeEmail(email)}:${Date.now()}:${generateSecureHex(8)}`).slice(0, 12);
  return `usr_${hashPart}`;
}

export function signPayload<T>(data: T, deviceSalt: string): SignedRecord<T> {
  const signedAt = Date.now();
  const signature = sha256Sync(`${deviceSalt}:sig:${CURRENT_SCHEMA_VERSION}:${canonicalStringify(data)}`);
  return { data, signature, signedAt };
}

export function verifySignedRecord<T>(record: SignedRecord<T> | undefined | null, deviceSalt: string): boolean {
  if (!record || typeof record !== 'object' || typeof record.signature !== 'string') return false;
  if (record.data === undefined || record.data === null) return false;
  const expected = sha256Sync(`${deviceSalt}:sig:${CURRENT_SCHEMA_VERSION}:${canonicalStringify(record.data)}`);
  return timingSafeEqual(record.signature, expected);
}

function computeSnapshotSignature(
  snapshot: Omit<SecureVaultSnapshot, 'snapshotSignature'>,
  deviceSalt: string,
): string {
  return sha256Sync(`${deviceSalt}:vault:${canonicalStringify(snapshot)}`);
}

function sealSnapshot(
  base: Omit<SecureVaultSnapshot, 'snapshotSignature'>,
  deviceSalt: string,
): SecureVaultSnapshot {
  const snapshotSignature = computeSnapshotSignature(base, deviceSalt);
  return { ...base, snapshotSignature };
}

function verifySnapshotIntegrity(
  candidate: unknown,
  deviceSalt: string,
): candidate is SecureVaultSnapshot {
  if (!candidate || typeof candidate !== 'object') return false;
  const snap = candidate as Partial<SecureVaultSnapshot>;
  if (typeof snap.snapshotSignature !== 'string') return false;
  if (typeof snap.schemaVersion !== 'number' || snap.schemaVersion < 1) return false;
  if (!snap.accounts || typeof snap.accounts !== 'object') return false;
  if (!snap.progress || typeof snap.progress !== 'object') return false;

  const base: Omit<SecureVaultSnapshot, 'snapshotSignature'> = {
    schemaVersion: snap.schemaVersion,
    updatedAt: typeof snap.updatedAt === 'number' ? snap.updatedAt : 0,
    activeSessionEmail: typeof snap.activeSessionEmail === 'string' ? snap.activeSessionEmail : null,
    accounts: snap.accounts,
    progress: snap.progress,
  };
  const expected = computeSnapshotSignature(base, deviceSalt);
  if (!timingSafeEqual(snap.snapshotSignature, expected)) {
    return false;
  }

  // Verify every individual account and progress signature
  for (const key of Object.keys(snap.accounts)) {
    if (!verifySignedRecord(snap.accounts[key], deviceSalt)) return false;
  }
  for (const key of Object.keys(snap.progress)) {
    if (!verifySignedRecord(snap.progress[key], deviceSalt)) return false;
  }
  return true;
}

export function normalizeSaveState(raw?: Partial<SaveState> | null): SaveState {
  const src = raw && typeof raw === 'object' ? raw : {};
  const highestRaw = Math.max(
    typeof src.highestUnlockedLevel === 'number' && Number.isFinite(src.highestUnlockedLevel)
      ? Math.floor(src.highestUnlockedLevel)
      : 1,
    typeof src.unlocked_level === 'number' && Number.isFinite(src.unlocked_level)
      ? Math.floor(src.unlocked_level)
      : 1,
  );
  const highest = Math.max(1, Math.min(MAX_TOTAL_LEVELS, highestRaw));
  const currentRaw =
    typeof src.currentLevel === 'number' && Number.isFinite(src.currentLevel)
      ? Math.floor(src.currentLevel)
      : highest;
  const current = Math.max(1, Math.min(highest, currentRaw));
  const hintsRaw =
    typeof src.hints_remaining === 'number' && Number.isFinite(src.hints_remaining)
      ? Math.max(0, Math.floor(src.hints_remaining))
      : 3;

  return {
    unlocked_level: highest,
    highestUnlockedLevel: highest,
    currentLevel: current,
    hints_remaining: hintsRaw,
    level_stars: src.level_stars && typeof src.level_stars === 'object' ? { ...src.level_stars } : {},
    best_times: src.best_times && typeof src.best_times === 'object' ? { ...src.best_times } : {},
    achievements: Array.isArray(src.achievements) ? [...src.achievements] : [],
    music_volume: typeof src.music_volume === 'number' ? src.music_volume : DEFAULT_SAVE.music_volume,
    sfx_volume: typeof src.sfx_volume === 'number' ? src.sfx_volume : DEFAULT_SAVE.sfx_volume,
    bgm_enabled: src.bgm_enabled !== false,
    sfx_enabled: src.sfx_enabled !== false,
    difficulty: src.difficulty === 'Normal' || src.difficulty === 'Mystery Master'
      ? src.difficulty
      : DEFAULT_SAVE.difficulty,
    show_clue_glints: src.show_clue_glints !== false,
  };
}

/**
 * Safely migrates any older vault schema version to CURRENT_SCHEMA_VERSION
 * without deleting or overwriting existing user IDs, emails, or progress.
 */
export function migrateVaultData(oldData: unknown, deviceSalt: string): SecureVaultSnapshot {
  const src = oldData && typeof oldData === 'object' ? (oldData as Record<string, unknown>) : {};
  const rawAccounts = (src.accounts && typeof src.accounts === 'object'
    ? src.accounts
    : {}) as Record<string, unknown>;
  const rawProgress = (src.progress && typeof src.progress === 'object'
    ? src.progress
    : {}) as Record<string, unknown>;

  const accounts: Record<string, SignedRecord<VaultAccountData>> = {};
  for (const [key, value] of Object.entries(rawAccounts)) {
    const email = normalizeEmail(key);
    if (!email || !value || typeof value !== 'object') continue;
    const maybeSigned = value as Partial<SignedRecord<Partial<VaultAccountData>>>;
    const inner = (maybeSigned.data && typeof maybeSigned.data === 'object'
      ? maybeSigned.data
      : value) as Partial<VaultAccountData>;
    if (typeof inner.passwordHash !== 'string' || !inner.passwordHash) continue;

    const normalized: VaultAccountData = {
      userId: typeof inner.userId === 'string' && inner.userId ? inner.userId : generateUserId(email),
      email,
      passwordHash: inner.passwordHash,
      createdAt: typeof inner.createdAt === 'number' && Number.isFinite(inner.createdAt)
        ? inner.createdAt
        : Date.now(),
      updatedAt: typeof inner.updatedAt === 'number' && Number.isFinite(inner.updatedAt)
        ? inner.updatedAt
        : Date.now(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    accounts[email] = signPayload(normalized, deviceSalt);
  }

  const progress: Record<string, SignedRecord<SaveState>> = {};
  for (const [key, value] of Object.entries(rawProgress)) {
    const email = normalizeEmail(key);
    if (!email || !value || typeof value !== 'object') continue;
    const maybeSigned = value as Partial<SignedRecord<Partial<SaveState>>>;
    const inner = (maybeSigned.data && typeof maybeSigned.data === 'object'
      ? maybeSigned.data
      : value) as Partial<SaveState>;
    progress[email] = signPayload(normalizeSaveState(inner), deviceSalt);
  }

  const rawSession = typeof src.activeSessionEmail === 'string'
    ? normalizeEmail(src.activeSessionEmail)
    : null;
  const activeSessionEmail = rawSession && accounts[rawSession] ? rawSession : null;

  return sealSnapshot(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt)
        ? src.updatedAt
        : Date.now(),
      activeSessionEmail,
      accounts,
      progress,
    },
    deviceSalt,
  );
}

// ---------- IndexedDB Low-Level Helpers ----------

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openVaultDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
          db.createObjectStore(VAULT_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openVaultDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
      const req = tx.objectStore(VAULT_STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await openVaultDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------- In-Memory Verified Cache ----------

let cachedDeviceSalt: string | null = null;
let cachedSnapshot: SecureVaultSnapshot | null = null;
let lastVerifiedSnapshot: SecureVaultSnapshot | null = null;
let initPromise: Promise<VaultInitReport> | null = null;

function readLocalSalt(): string | null {
  try {
    const val = localStorage.getItem(VAULT_SALT_LOCAL_KEY);
    return typeof val === 'string' && val.length >= 16 ? val : null;
  } catch {
    return null;
  }
}

function writeLocalSalt(salt: string): void {
  try {
    localStorage.setItem(VAULT_SALT_LOCAL_KEY, salt);
  } catch {
    // ignore
  }
}

function ensureSyncSalt(): string {
  if (cachedDeviceSalt) return cachedDeviceSalt;
  const fromLocal = readLocalSalt();
  if (fromLocal) {
    cachedDeviceSalt = fromLocal;
    return fromLocal;
  }
  const generated = generateSecureHex(32);
  cachedDeviceSalt = generated;
  writeLocalSalt(generated);
  void idbPut(VAULT_SALT_IDB_KEY, generated);
  return generated;
}

function readLocalVaultRaw(): unknown | null {
  try {
    const raw = localStorage.getItem(VAULT_LOCAL_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeLocalVault(snapshot: SecureVaultSnapshot): void {
  try {
    localStorage.setItem(VAULT_LOCAL_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

function cloneSnapshot(snap: SecureVaultSnapshot): SecureVaultSnapshot {
  return JSON.parse(JSON.stringify(snap)) as SecureVaultSnapshot;
}

function persistVerifiedSnapshot(snapshot: SecureVaultSnapshot): void {
  cachedSnapshot = snapshot;
  lastVerifiedSnapshot = cloneSnapshot(snapshot);
  writeLocalVault(snapshot);
  void idbPut(VAULT_PRIMARY_KEY, snapshot);
  void idbPut(VAULT_LAST_VERIFIED_KEY, snapshot);
}

function mergeLegacyStorageIntoSnapshot(snapshot: SecureVaultSnapshot, deviceSalt: string): number {
  let migrated = 0;
  try {
    const rawAccounts = localStorage.getItem(LEGACY_ACCOUNTS_KEY);
    if (rawAccounts) {
      const parsed = JSON.parse(rawAccounts) as Record<
        string,
        { email?: string; passwordHash?: string; createdAt?: number }
      >;
      if (parsed && typeof parsed === 'object') {
        for (const [k, acc] of Object.entries(parsed)) {
          const email = normalizeEmail(acc?.email || k);
          if (!email || !acc?.passwordHash) continue;
          if (!snapshot.accounts[email]) {
            const accountData: VaultAccountData = {
              userId: generateUserId(email),
              email,
              passwordHash: acc.passwordHash,
              createdAt: typeof acc.createdAt === 'number' ? acc.createdAt : Date.now(),
              updatedAt: Date.now(),
              schemaVersion: CURRENT_SCHEMA_VERSION,
            };
            snapshot.accounts[email] = signPayload(accountData, deviceSalt);
            migrated += 1;
          }
          if (!snapshot.progress[email]) {
            const rawProg = localStorage.getItem(`${LEGACY_PROGRESS_PREFIX}${email}`);
            if (rawProg) {
              try {
                const parsedProg = JSON.parse(rawProg) as Partial<SaveState>;
                snapshot.progress[email] = signPayload(normalizeSaveState(parsedProg), deviceSalt);
              } catch {
                snapshot.progress[email] = signPayload(normalizeSaveState(null), deviceSalt);
              }
            } else {
              snapshot.progress[email] = signPayload(normalizeSaveState(null), deviceSalt);
            }
          }
        }
      }
    }

    if (!snapshot.activeSessionEmail) {
      const legacySession = localStorage.getItem(LEGACY_SESSION_KEY);
      if (legacySession) {
        const email = normalizeEmail(legacySession);
        if (snapshot.accounts[email]) {
          snapshot.activeSessionEmail = email;
        }
      }
    }
  } catch {
    // ignore corrupt legacy entries
  }
  return migrated;
}

function createEmptySnapshot(deviceSalt: string): SecureVaultSnapshot {
  return sealSnapshot(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: Date.now(),
      activeSessionEmail: null,
      accounts: {},
      progress: {},
    },
    deviceSalt,
  );
}

/**
 * Startup initializer for the dual IndexedDB + localStorage secure vault.
 * - Restores automatically from IndexedDB if localStorage was cleared.
 * - Verifies SHA-256 signatures and restores last verified state on tampering.
 * - Migrates older schemas & legacy v3 keys non-destructively.
 */
export function initializeSecureVault(): Promise<VaultInitReport> {
  if (initPromise) return initPromise;

  initPromise = (async (): Promise<VaultInitReport> => {
    // 1. Resolve persistent device-bound salt (IndexedDB takes priority if localStorage was wiped)
    const [idbSalt, idbPrimaryRaw, idbLastVerifiedRaw] = await Promise.all([
      idbGet<string>(VAULT_SALT_IDB_KEY),
      idbGet<unknown>(VAULT_PRIMARY_KEY),
      idbGet<unknown>(VAULT_LAST_VERIFIED_KEY),
    ]);
    const localSalt = readLocalSalt();
    const deviceSalt =
      (typeof idbSalt === 'string' && idbSalt.length >= 16 ? idbSalt : null) ||
      localSalt ||
      generateSecureHex(32);

    cachedDeviceSalt = deviceSalt;
    if (localSalt !== deviceSalt) writeLocalSalt(deviceSalt);
    if (idbSalt !== deviceSalt) await idbPut(VAULT_SALT_IDB_KEY, deviceSalt);

    const localRaw = readLocalVaultRaw();
    const idbPrimaryValid = verifySnapshotIntegrity(idbPrimaryRaw, deviceSalt);
    const idbLastValid = verifySnapshotIntegrity(idbLastVerifiedRaw, deviceSalt);
    const localValid = verifySnapshotIntegrity(localRaw, deviceSalt);

    let restoredFromTamper = false;
    let restoredFromClearedLocal = false;
    let source: VaultInitReport['source'] = 'fresh';
    let chosen: SecureVaultSnapshot | null = null;

    if (idbPrimaryRaw !== null && !idbPrimaryValid) restoredFromTamper = true;
    if (localRaw !== null && !localValid) restoredFromTamper = true;

    if (idbPrimaryValid && localValid) {
      // Pick the freshest verified snapshot
      chosen =
        (idbPrimaryRaw as SecureVaultSnapshot).updatedAt >= (localRaw as SecureVaultSnapshot).updatedAt
          ? (idbPrimaryRaw as SecureVaultSnapshot)
          : (localRaw as SecureVaultSnapshot);
      source = chosen === idbPrimaryRaw ? 'indexeddb' : 'localstorage';
    } else if (idbPrimaryValid) {
      chosen = idbPrimaryRaw as SecureVaultSnapshot;
      if (localRaw === null) restoredFromClearedLocal = true;
      source = 'indexeddb';
    } else if (localValid) {
      chosen = localRaw as SecureVaultSnapshot;
      source = 'localstorage';
    } else if (idbLastValid) {
      chosen = idbLastVerifiedRaw as SecureVaultSnapshot;
      restoredFromTamper = true;
      source = 'last_verified';
    } else if (
      idbPrimaryRaw &&
      typeof idbPrimaryRaw === 'object' &&
      typeof (idbPrimaryRaw as { schemaVersion?: number }).schemaVersion === 'number' &&
      (idbPrimaryRaw as { schemaVersion: number }).schemaVersion < CURRENT_SCHEMA_VERSION
    ) {
      // Older schema version — migrate non-destructively
      chosen = migrateVaultData(idbPrimaryRaw, deviceSalt);
      source = 'indexeddb';
    } else if (
      localRaw &&
      typeof localRaw === 'object' &&
      typeof (localRaw as { schemaVersion?: number }).schemaVersion === 'number' &&
      (localRaw as { schemaVersion: number }).schemaVersion < CURRENT_SCHEMA_VERSION
    ) {
      chosen = migrateVaultData(localRaw, deviceSalt);
      source = 'localstorage';
    }

    if (!chosen) {
      chosen = createEmptySnapshot(deviceSalt);
      source = 'fresh';
    }

    // Safely migrate any pre-existing legacy accounts/progress without deleting them
    const migratedLegacyCount = mergeLegacyStorageIntoSnapshot(chosen, deviceSalt);
    if (migratedLegacyCount > 0 && source === 'fresh') {
      source = 'legacy_migrated';
    }

    // Ensure schema is current and snapshot signature is freshly sealed
    const finalSnapshot = sealSnapshot(
      {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: migratedLegacyCount > 0 ? Date.now() : chosen.updatedAt,
        activeSessionEmail: chosen.activeSessionEmail,
        accounts: chosen.accounts,
        progress: chosen.progress,
      },
      deviceSalt,
    );

    persistVerifiedSnapshot(finalSnapshot);
    safeDebugLog('Secure vault initialized');

    return {
      source,
      restoredFromTamper,
      restoredFromClearedLocal,
      migratedLegacyCount,
      accountCount: Object.keys(finalSnapshot.accounts).length,
    };
  })();

  return initPromise;
}

// ---------- Synchronous Vault Accessors (Mirrored to IndexedDB) ----------

export function getVerifiedVaultSnapshot(): SecureVaultSnapshot {
  const deviceSalt = ensureSyncSalt();

  // Check live localStorage mirror for tampering on every read
  const localRaw = readLocalVaultRaw();
  if (localRaw !== null && !verifySnapshotIntegrity(localRaw, deviceSalt)) {
    // Reject tampered localStorage and immediately restore last verified snapshot
    const fallback = lastVerifiedSnapshot || cachedSnapshot || createEmptySnapshot(deviceSalt);
    writeLocalVault(fallback);
    cachedSnapshot = fallback;
    return fallback;
  }

  if (cachedSnapshot) {
    return cachedSnapshot;
  }

  if (localRaw !== null && verifySnapshotIntegrity(localRaw, deviceSalt)) {
    cachedSnapshot = localRaw;
    lastVerifiedSnapshot = cloneSnapshot(localRaw);
    return localRaw;
  }

  // Bootstrap from legacy storage if accessed synchronously before async init finishes
  const fresh = createEmptySnapshot(deviceSalt);
  mergeLegacyStorageIntoSnapshot(fresh, deviceSalt);
  const sealed = sealSnapshot(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: fresh.updatedAt,
      activeSessionEmail: fresh.activeSessionEmail,
      accounts: fresh.accounts,
      progress: fresh.progress,
    },
    deviceSalt,
  );
  cachedSnapshot = sealed;
  lastVerifiedSnapshot = cloneSnapshot(sealed);
  return sealed;
}

function commitSnapshotUpdate(
  mutator: (draft: SecureVaultSnapshot, deviceSalt: string) => void,
): SecureVaultSnapshot {
  const deviceSalt = ensureSyncSalt();
  const base = cloneSnapshot(getVerifiedVaultSnapshot());
  mutator(base, deviceSalt);
  const sealed = sealSnapshot(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: Date.now(),
      activeSessionEmail: base.activeSessionEmail,
      accounts: base.accounts,
      progress: base.progress,
    },
    deviceSalt,
  );
  persistVerifiedSnapshot(sealed);
  return sealed;
}

export function getAllVaultAccounts(): Record<string, VaultAccountData> {
  const snap = getVerifiedVaultSnapshot();
  const deviceSalt = ensureSyncSalt();
  const out: Record<string, VaultAccountData> = {};
  for (const [email, rec] of Object.entries(snap.accounts)) {
    if (verifySignedRecord(rec, deviceSalt)) {
      out[email] = { ...rec.data };
    }
  }
  return out;
}

export function putVaultAccount(account: {
  email: string;
  passwordHash: string;
  createdAt?: number;
  userId?: string;
}): VaultAccountData {
  const email = normalizeEmail(account.email);
  let saved!: VaultAccountData;
  commitSnapshotUpdate((draft, salt) => {
    const existing = draft.accounts[email]?.data;
    saved = {
      userId: account.userId || existing?.userId || generateUserId(email),
      email,
      passwordHash: account.passwordHash,
      createdAt: account.createdAt ?? existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    draft.accounts[email] = signPayload(saved, salt);
  });
  return saved;
}

export function removeVaultAccount(rawEmail: string): void {
  const email = normalizeEmail(rawEmail);
  commitSnapshotUpdate((draft) => {
    delete draft.accounts[email];
    delete draft.progress[email];
    if (draft.activeSessionEmail === email) {
      draft.activeSessionEmail = null;
    }
  });
}

export function getVaultSessionEmail(): string | null {
  const snap = getVerifiedVaultSnapshot();
  if (!snap.activeSessionEmail) return null;
  const email = normalizeEmail(snap.activeSessionEmail);
  const deviceSalt = ensureSyncSalt();
  const rec = snap.accounts[email];
  return rec && verifySignedRecord(rec, deviceSalt) ? email : null;
}

export function setVaultSessionEmail(rawEmail: string | null): void {
  const email = rawEmail ? normalizeEmail(rawEmail) : null;
  commitSnapshotUpdate((draft) => {
    draft.activeSessionEmail = email && draft.accounts[email] ? email : null;
  });
}

export function getVaultProgress(rawEmail: string): SaveState | null {
  const email = normalizeEmail(rawEmail);
  const snap = getVerifiedVaultSnapshot();
  const deviceSalt = ensureSyncSalt();
  const rec = snap.progress[email];
  if (!rec) return null;
  if (!verifySignedRecord(rec, deviceSalt)) {
    // Reject tampered record and try lastVerifiedSnapshot
    const backupRec = lastVerifiedSnapshot?.progress[email];
    if (backupRec && verifySignedRecord(backupRec, deviceSalt)) {
      return normalizeSaveState(backupRec.data);
    }
    return null;
  }
  return normalizeSaveState(rec.data);
}

export function putVaultProgress(rawEmail: string, progress: SaveState): SaveState {
  const email = normalizeEmail(rawEmail);
  const normalized = normalizeSaveState(progress);
  commitSnapshotUpdate((draft, salt) => {
    draft.progress[email] = signPayload(normalized, salt);
  });
  return normalized;
}

// ---------- Encrypted Account Backup & Restore Codes (PBKDF2 + AES-256-GCM) ----------

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveBackupAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

interface EncryptedBackupPayload {
  schemaVersion: number;
  exportedAt: number;
  account: VaultAccountData;
  progress: SaveState;
  integrity: string;
}

/**
 * Generates an AES-256-GCM encrypted backup code for the player's account
 * and full progress so they can restore it after uninstalling or switching devices.
 */
export async function exportAccountBackupCode(rawEmail: string, passphrase: string): Promise<string> {
  const email = normalizeEmail(rawEmail);
  if (!passphrase || passphrase.length < 6) {
    throw new Error('Backup passphrase must be at least 6 characters long.');
  }
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Encrypted backup requires a secure browser or modern WebView.');
  }

  const accounts = getAllVaultAccounts();
  const account = accounts[email];
  if (!account) {
    throw new Error('No verified account found to export.');
  }
  const progress = getVaultProgress(email) || normalizeSaveState(null);

  const core = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: Date.now(),
    account,
    progress,
  };
  const payload: EncryptedBackupPayload = {
    ...core,
    integrity: sha256Sync(`backup:${canonicalStringify(core)}`),
  };

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupAesKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = new Uint8Array(
    await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext),
  );

  // Format: [salt(16)][iv(12)][ciphertext+tag]
  const combined = new Uint8Array(salt.length + iv.length + ciphertext.length);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(ciphertext, salt.length + iv.length);

  return `${BACKUP_CODE_PREFIX}${bytesToBase64Url(combined)}`;
}

/**
 * Decrypts, verifies, and restores a player's account and progress into BOTH
 * IndexedDB and localStorage using a fresh device-bound integrity signature.
 */
export async function restoreAccountFromBackupCode(
  rawCode: string,
  passphrase: string,
): Promise<{ ok: true; email: string; userId: string } | { ok: false; error: string }> {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(BACKUP_CODE_PREFIX)) {
    return { ok: false, error: 'Invalid backup code format. Code must start with DOORS100-BK1:.' };
  }
  if (!passphrase || passphrase.length < 6) {
    return { ok: false, error: 'Please enter the passphrase used to create this backup.' };
  }
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return { ok: false, error: 'Encrypted restore requires a secure browser or modern WebView.' };
  }

  try {
    const combined = base64UrlToBytes(trimmed.slice(BACKUP_CODE_PREFIX.length));
    if (combined.length < 44) {
      return { ok: false, error: 'Backup code appears incomplete or corrupted.' };
    }
    const salt = combined.slice(0, 16);
    const iv = combined.slice(16, 28);
    const ciphertext = combined.slice(28);

    const key = await deriveBackupAesKey(passphrase, salt);
    const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const decoded = new TextDecoder().decode(plainBuf);
    const parsed = JSON.parse(decoded) as Partial<EncryptedBackupPayload>;

    if (!parsed.account || typeof parsed.account.email !== 'string' || !parsed.account.passwordHash) {
      return { ok: false, error: 'Backup payload is missing account credentials.' };
    }

    const core = {
      schemaVersion: parsed.schemaVersion ?? CURRENT_SCHEMA_VERSION,
      exportedAt: parsed.exportedAt ?? 0,
      account: parsed.account,
      progress: parsed.progress ?? normalizeSaveState(null),
    };
    const expectedIntegrity = sha256Sync(`backup:${canonicalStringify(core)}`);
    if (typeof parsed.integrity !== 'string' || !timingSafeEqual(parsed.integrity, expectedIntegrity)) {
      return { ok: false, error: 'Backup integrity check failed. Data may be tampered.' };
    }

    const email = normalizeEmail(parsed.account.email);
    const normalizedProgress = normalizeSaveState(parsed.progress);
    const savedAccount = putVaultAccount({
      userId: parsed.account.userId || generateUserId(email),
      email,
      passwordHash: parsed.account.passwordHash,
      createdAt: parsed.account.createdAt || Date.now(),
    });
    putVaultProgress(email, normalizedProgress);
    setVaultSessionEmail(email);

    return { ok: true, email, userId: savedAccount.userId };
  } catch {
    return { ok: false, error: 'Could not decrypt backup code. Check the code and passphrase.' };
  }
}

// ---------- Vault Compatibility Helpers for backupRestore.ts ----------

export type UserVaultData = SecureVaultSnapshot;

export async function loadVault(): Promise<UserVaultData> {
  await initializeSecureVault();
  return cloneSnapshot(getVerifiedVaultSnapshot());
}

export async function saveVault(data: UserVaultData): Promise<UserVaultData> {
  const deviceSalt = ensureSyncSalt();
  const migrated = migrateVaultData(data, deviceSalt);
  persistVerifiedSnapshot(migrated);
  return migrated;
}

