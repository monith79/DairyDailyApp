/**
 * Offline-first Encrypted IndexedDB Storage ("daymark-encrypted-vault").
 * Every diary entry and photo stored on-device is encrypted at rest with a non-extractable
 * AES-256-GCM device CryptoKey stored inside IndexedDB.
 */
import type { DiaryEntry, DiaryPhoto } from '../types/diary';
import { decryptJsonWithKey, encryptJsonWithKey, generateDeviceKey } from './crypto';

const DB_NAME = 'daymark-encrypted-vault';
const DB_VERSION = 1;
const STORE_KEYS = 'keys';
const STORE_ENTRIES = 'entries';
const STORE_PHOTOS = 'photos';
const DEVICE_KEY_ID = 'device-aes-gcm-key-v1';

interface EncryptedRecord {
  id: string;
  entryId?: string;
  ciphertext: string;
  iv: string;
  updatedAtMs: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let cachedDeviceKey: CryptoKey | null = null;

function openVaultDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        db.createObjectStore(STORE_ENTRIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        const photoStore = db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
        photoStore.createIndex('byEntry', 'entryId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function getOrCreateDeviceKey(): Promise<CryptoKey> {
  if (cachedDeviceKey) return cachedDeviceKey;
  const db = await openVaultDB();

  const existing = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readonly');
    const req = tx.objectStore(STORE_KEYS).get(DEVICE_KEY_ID);
    req.onsuccess = () => resolve(req.result?.key ?? null);
    req.onerror = () => reject(req.error);
  });

  if (existing) {
    cachedDeviceKey = existing;
    return existing;
  }

  const newKey = await generateDeviceKey();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readwrite');
    tx.objectStore(STORE_KEYS).put({ id: DEVICE_KEY_ID, key: newKey });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  cachedDeviceKey = newKey;
  return newKey;
}

export async function saveLocalEntry(entry: DiaryEntry): Promise<void> {
  const db = await openVaultDB();
  const key = await getOrCreateDeviceKey();
  const { ciphertext, iv } = await encryptJsonWithKey(entry, key);
  const record: EncryptedRecord = {
    id: entry.date,
    ciphertext,
    iv,
    updatedAtMs: entry.updatedAtMs,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ENTRIES, 'readwrite');
    tx.objectStore(STORE_ENTRIES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalEntry(date: string): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_ENTRIES, STORE_PHOTOS], 'readwrite');
    tx.objectStore(STORE_ENTRIES).delete(date);
    const index = tx.objectStore(STORE_PHOTOS).index('byEntry');
    const cursorReq = index.openCursor(IDBKeyRange.only(date));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllLocalEntries(): Promise<DiaryEntry[]> {
  const db = await openVaultDB();
  const key = await getOrCreateDeviceKey();
  const records = await new Promise<EncryptedRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_ENTRIES, 'readonly');
    const req = tx.objectStore(STORE_ENTRIES).getAll();
    req.onsuccess = () => resolve(req.result as EncryptedRecord[]);
    req.onerror = () => reject(req.error);
  });

  const entries: DiaryEntry[] = [];
  for (const rec of records) {
    try {
      const entry = await decryptJsonWithKey<DiaryEntry>(rec.ciphertext, rec.iv, key);
      entries.push(entry);
    } catch {
      // Skip corrupted local records cleanly
    }
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export async function saveLocalPhoto(photo: DiaryPhoto): Promise<void> {
  const db = await openVaultDB();
  const key = await getOrCreateDeviceKey();
  const { ciphertext, iv } = await encryptJsonWithKey(photo, key);
  const record: EncryptedRecord = {
    id: photo.id,
    entryId: photo.entryId,
    ciphertext,
    iv,
    updatedAtMs: photo.updatedAtMs,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalPhoto(photoId: string): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).delete(photoId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalPhotosForEntry(entryId: string): Promise<DiaryPhoto[]> {
  const db = await openVaultDB();
  const key = await getOrCreateDeviceKey();
  const records = await new Promise<EncryptedRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readonly');
    const index = tx.objectStore(STORE_PHOTOS).index('byEntry');
    const req = index.getAll(IDBKeyRange.only(entryId));
    req.onsuccess = () => resolve(req.result as EncryptedRecord[]);
    req.onerror = () => reject(req.error);
  });

  const photos: DiaryPhoto[] = [];
  for (const rec of records) {
    try {
      const photo = await decryptJsonWithKey<DiaryPhoto>(rec.ciphertext, rec.iv, key);
      photos.push(photo);
    } catch {
      // Ignore unreadable photo
    }
  }
  return photos.sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export async function getAllLocalPhotos(): Promise<DiaryPhoto[]> {
  const db = await openVaultDB();
  const key = await getOrCreateDeviceKey();
  const records = await new Promise<EncryptedRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readonly');
    const req = tx.objectStore(STORE_PHOTOS).getAll();
    req.onsuccess = () => resolve(req.result as EncryptedRecord[]);
    req.onerror = () => reject(req.error);
  });

  const photos: DiaryPhoto[] = [];
  for (const rec of records) {
    try {
      const photo = await decryptJsonWithKey<DiaryPhoto>(rec.ciphertext, rec.iv, key);
      photos.push(photo);
    } catch {
      // Ignore unreadable photo
    }
  }
  return photos;
}
