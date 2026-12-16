import { MAX_UPLOADED_MEDIA_BYTES } from '../domain';

const MEDIA_DB_NAME = 'tapquiz_media_db_v1';
const MEDIA_STORE = 'media';

export type UploadedMediaRecord = {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
};

/** What IndexedDB holds: the file as a Blob, or as raw bytes where the browser refuses to store a Blob. */
type StoredMediaRecord = Omit<UploadedMediaRecord, 'blob'> & { blob?: Blob; data?: ArrayBuffer };

const acceptedMimeTypes: Record<string, string> = {
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/ogg': 'audio/ogg',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/webm': 'audio/webm',
  'video/webm': 'video/webm',
  'video/mp4': 'video/mp4',
};

const supportedMimeTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.mpeg': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
};

export type MediaErrorCode = 'unsupported' | 'blocked' | 'open' | 'empty' | 'tooLarge' | 'type' | 'storage' | 'load';

/** Media failures carry a code so the UI can show them in the active language. */
export class MediaError extends Error {
  constructor(readonly code: MediaErrorCode, message: string) {
    super(message);
    this.name = 'MediaError';
  }
}

let databasePromise: Promise<IDBDatabase> | undefined;

function openMediaDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new MediaError('unsupported', 'This browser does not support persistent media storage.'));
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
        reject(new MediaError('open', request.error?.message ?? 'Could not open the media library.'));
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new MediaError('blocked', 'Media storage is blocked by another browser tab. Close it and retry.'));
      };
    });
  }
  return databasePromise;
}

export function normalizedMimeType(file: Pick<File, 'name' | 'type'>): string {
  const declared = acceptedMimeTypes[file.type.toLowerCase()];
  if (declared) return declared;
  const dot = file.name.lastIndexOf('.');
  if (dot < 0) return '';
  return supportedMimeTypes[file.name.slice(dot).toLowerCase()] ?? '';
}

function completeTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new MediaError('storage', transaction.error?.message ?? 'Media storage failed.'));
    transaction.onabort = () => reject(new MediaError('storage', transaction.error?.message ?? 'Media storage was interrupted.'));
  });
}

export async function saveUploadedMedia(file: File): Promise<UploadedMediaRecord> {
  if (file.size === 0) throw new MediaError('empty', 'Choose a non-empty audio or video file.');
  if (file.size > MAX_UPLOADED_MEDIA_BYTES) throw new MediaError('tooLarge', 'Audio and video uploads must be 10 MiB or smaller.');
  const mimeType = normalizedMimeType(file);
  if (!mimeType) throw new MediaError('type', 'Supported uploads are MP3, OGG, WAV, WEBM, and MP4.');
  const meta = { id: crypto.randomUUID(), fileName: file.name, mimeType, size: file.size, createdAt: Date.now() };
  const record: UploadedMediaRecord = { ...meta, blob: file.slice(0, file.size, mimeType) };
  try {
    await writeMedia(record);
  } catch (error) {
    // Safari in a private window cannot keep a Blob in IndexedDB ("Error preparing Blob/File data"); raw bytes always work.
    try {
      await writeMedia({ ...meta, data: await file.arrayBuffer() });
    } catch {
      throw error;
    }
  }
  return record;
}

async function writeMedia(record: StoredMediaRecord): Promise<void> {
  const database = await openMediaDatabase();
  try {
    const transaction = database.transaction(MEDIA_STORE, 'readwrite');
    transaction.objectStore(MEDIA_STORE).put(record);
    await completeTransaction(transaction);
  } catch (error) {
    throw error instanceof MediaError ? error : new MediaError('storage', error instanceof Error ? error.message : 'Media storage failed.');
  }
}

export async function getUploadedMedia(id: string): Promise<UploadedMediaRecord | null> {
  const database = await openMediaDatabase();
  const transaction = database.transaction(MEDIA_STORE, 'readonly');
  const request = transaction.objectStore(MEDIA_STORE).get(id) as IDBRequest<StoredMediaRecord | undefined>;
  const stored = await new Promise<StoredMediaRecord | null>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(new MediaError('load', request.error?.message ?? 'Could not load the saved media file.'));
  });
  await completeTransaction(transaction);
  if (!stored) return null;
  const { data, blob, ...rest } = stored;
  return { ...rest, blob: blob ?? new Blob(data ? [data] : [], { type: stored.mimeType }) };
}

export async function deleteUploadedMedia(id: string): Promise<void> {
  const database = await openMediaDatabase();
  const transaction = database.transaction(MEDIA_STORE, 'readwrite');
  transaction.objectStore(MEDIA_STORE).delete(id);
  await completeTransaction(transaction);
}
