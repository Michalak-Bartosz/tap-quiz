import { MAX_UPLOADED_MEDIA_BYTES } from './domain';

export const MEDIA_DB_NAME = 'tapquiz_media_db_v1';
const MEDIA_STORE = 'media';

export type UploadedMediaRecord = {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
};

const supportedMimeTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.mpeg': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
};

let databasePromise: Promise<IDBDatabase> | undefined;

function openMediaDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('This browser does not support persistent media storage.'));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(MEDIA_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(MEDIA_STORE)) {
          database.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error ?? new Error('Could not open the media library.'));
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new Error('Media storage is blocked by another browser tab. Close it and retry.'));
      };
    });
  }
  return databasePromise;
}

function normalizedMimeType(file: File): string {
  if (file.type && Object.values(supportedMimeTypes).includes(file.type.toLowerCase())) {
    return file.type.toLowerCase();
  }
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  return supportedMimeTypes[extension] ?? '';
}

function completeTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Media storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Media storage was interrupted.'));
  });
}

export async function saveUploadedMedia(file: File): Promise<UploadedMediaRecord> {
  if (file.size === 0) throw new Error('Choose a non-empty audio or video file.');
  if (file.size > MAX_UPLOADED_MEDIA_BYTES) throw new Error('Audio and video uploads must be 10 MiB or smaller.');
  const mimeType = normalizedMimeType(file);
  if (!mimeType) throw new Error('Supported uploads are MP3, OGG, WAV, WEBM, and MP4.');
  const record: UploadedMediaRecord = {
    id: crypto.randomUUID(),
    blob: file.slice(0, file.size, mimeType),
    fileName: file.name,
    mimeType,
    size: file.size,
    createdAt: Date.now(),
  };
  const database = await openMediaDatabase();
  const transaction = database.transaction(MEDIA_STORE, 'readwrite');
  transaction.objectStore(MEDIA_STORE).put(record);
  await completeTransaction(transaction);
  return record;
}

export async function getUploadedMedia(id: string): Promise<UploadedMediaRecord | null> {
  const database = await openMediaDatabase();
  const transaction = database.transaction(MEDIA_STORE, 'readonly');
  const request = transaction.objectStore(MEDIA_STORE).get(id) as IDBRequest<UploadedMediaRecord | undefined>;
  const record = await new Promise<UploadedMediaRecord | null>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error('Could not load the saved media file.'));
  });
  await completeTransaction(transaction);
  return record;
}

export async function deleteUploadedMedia(id: string): Promise<void> {
  const database = await openMediaDatabase();
  const transaction = database.transaction(MEDIA_STORE, 'readwrite');
  transaction.objectStore(MEDIA_STORE).delete(id);
  await completeTransaction(transaction);
}
