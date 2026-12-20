/**
 * Full-Vault Encrypted Backup & Restore Utility (D100BK1: format).
 * Uses PBKDF2 (100,000 iterations, SHA-256) + AES-256-GCM.
 */

import { loadVault, saveVault, UserVaultData } from './secureVault';

const BACKUP_PREFIX = 'D100BK1:';
const PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function exportEncryptedBackup(userPin: string): Promise<string> {
  const pin = userPin.trim();
  if (pin.length < 4) {
    throw new Error('Backup PIN or passphrase must be at least 4 characters long.');
  }
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Encrypted backup requires a secure browser or modern WebView.');
  }

  const vault = await loadVault();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(vault));
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const combined = new Uint8Array(salt.length + iv.length + cipherBuffer.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(cipherBuffer), salt.length + iv.length);

  return `${BACKUP_PREFIX}${bytesToBase64(combined)}`;
}

export async function importEncryptedBackup(
  backupCode: string,
  userPin: string,
): Promise<UserVaultData> {
  const trimmed = backupCode.trim();
  if (!trimmed.startsWith(BACKUP_PREFIX)) {
    throw new Error('Invalid backup code format.');
  }
  const pin = userPin.trim();
  if (pin.length < 4) {
    throw new Error('Please enter the PIN or passphrase used to create this backup.');
  }
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Encrypted restore requires a secure browser or modern WebView.');
  }

  const rawBytes = base64ToBytes(trimmed.slice(BACKUP_PREFIX.length).trim());
  if (rawBytes.length < 44) {
    throw new Error('Backup code appears incomplete or corrupted.');
  }

  const salt = rawBytes.slice(0, 16);
  const iv = rawBytes.slice(16, 28);
  const ciphertext = rawBytes.slice(28);
  const key = await deriveKey(pin, salt);
  const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  const parsed = JSON.parse(new TextDecoder().decode(plainBuffer)) as UserVaultData;
  return saveVault(parsed);
}
