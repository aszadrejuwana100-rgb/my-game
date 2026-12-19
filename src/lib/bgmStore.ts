/**
 * Permanent offline IndexedDB storage for custom uploaded BGM audio files.
 * Stores raw File/Blob binary data instead of Base64 in localStorage so large
 * MP3 / WAV / OGG songs persist cleanly across app restarts on mobile & WebView.
 */

const DB_NAME = 'doors_escape_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'bgm';
const RECORD_KEY = 'custom_bgm';

export interface SavedCustomBgm {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  updatedAt: number;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open media database'));
      request.onblocked = () => reject(new Error('Media database blocked'));
    } catch (err) {
      reject(err);
    }
  });
}

export async function saveCustomBgm(file: File): Promise<SavedCustomBgm | null> {
  if (!isIndexedDbAvailable()) return null;

  const record: SavedCustomBgm = {
    id: RECORD_KEY,
    blob: file,
    name: file.name || 'custom_song',
    type: file.type || 'audio/mpeg',
    updatedAt: Date.now(),
  };

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onerror = () => reject(req.error ?? new Error('Failed to save custom song'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
    });
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function loadCustomBgm(): Promise<SavedCustomBgm | null> {
  if (!isIndexedDbAvailable()) return null;

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDb();
    const record = await new Promise<SavedCustomBgm | undefined>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as SavedCustomBgm | undefined);
      req.onerror = () => reject(req.error ?? new Error('Failed to read custom song'));
    });

    if (!record || !(record.blob instanceof Blob) || record.blob.size === 0) {
      return null;
    }
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearCustomBgmStore(): Promise<void> {
  if (!isIndexedDbAvailable()) return;

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(RECORD_KEY);
      req.onerror = () => reject(req.error ?? new Error('Failed to delete custom song'));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
    });
  } catch {
    // Gracefully ignore cleanup errors on restricted WebViews
  } finally {
    db?.close();
  }
}
