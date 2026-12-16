import { CUSTOM_QUIZZES_KEY, toQuizPackage, validateQuiz, type Quiz, type StoredQuizEntry } from '../domain';
import { CUSTOM_QUIZZES_BACKUP_KEY, readCustomQuizzes } from './storage';
import { getImages, pendingRefs } from './imageStore';
import type { TranslationKey } from '../i18n';
import { isKeyVolatile } from './resilientStorage';
import { requestPersistentStorage } from './persistentStorage';

/**
 * The quiz library lives in IndexedDB (no 5 MB cap, pictures stay inline in each record).
 * localStorage is only (a) the place older versions kept the library, which is migrated once, and
 * (b) the fallback when IndexedDB is unavailable (some private modes) or the migration did not succeed.
 */
export const LIBRARY_DB_NAME = 'tapquiz_library_v1';
const LIBRARY_STORE = 'quizzes';
const CHANGES_CHANNEL = 'tapquiz_library_changes';
const OPEN_TIMEOUT_MS = 8000;

export type LibraryBackend = 'indexeddb' | 'localStorage';
export type LibraryNotice = { key: TranslationKey; values?: Record<string, string | number>; tone: 'warning' | 'error' };

type LibraryState = {
  backend: LibraryBackend;
  database?: IDBDatabase;
  /** Ids of quizzes known to be in the store, so a save only writes what changed and only deletes what was there. */
  knownIds: Set<string>;
  notices: LibraryNotice[];
};

const state: LibraryState = { backend: 'localStorage', knownIds: new Set(), notices: [] };
let initial: Quiz[] | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

/** True when the last write only reached memory (blocked or full storage): the library will not survive a reload. */
export const libraryIsVolatile = (): boolean => state.backend !== 'indexeddb' && isKeyVolatile(localStorage, CUSTOM_QUIZZES_KEY);

export const libraryBackend = (): LibraryBackend => state.backend;

/** Messages the first load produced (failed migration, lost pictures); shown once by the app. */
export function takeLibraryNotices(): LibraryNotice[] {
  return state.notices.splice(0);
}

/** The library as loaded before the first render. */
export function takeInitialLibrary(): Quiz[] {
  const quizzes = initial ?? [];
  initial = null;
  return quizzes;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available.')); return; }
    const timer = setTimeout(() => reject(new Error('IndexedDB did not answer in time.')), OPEN_TIMEOUT_MS);
    const settle = <T,>(done: (value: T) => void) => (value: T) => { clearTimeout(timer); done(value); };
    try {
      const request = indexedDB.open(LIBRARY_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(LIBRARY_STORE)) request.result.createObjectStore(LIBRARY_STORE, { keyPath: 'storageId' });
      };
      request.onsuccess = settle(() => resolve(request.result));
      request.onerror = settle(() => reject(request.error ?? new Error('Could not open the quiz library.')));
      request.onblocked = settle(() => reject(new Error('The quiz library is blocked by another tab.')));
    } catch (error) { clearTimeout(timer); reject(error instanceof Error ? error : new Error(String(error))); }
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Quiz library write failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Quiz library write was interrupted.'));
  });
}

function readAllRecords(database: IDBDatabase): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(LIBRARY_STORE, 'readonly').objectStore(LIBRARY_STORE).getAll();
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error ?? new Error('Could not read the quiz library.'));
  });
}

/** One stored record to a validated quiz; anything unreadable is skipped (and left untouched in the store). */
function recordToQuiz(entry: unknown): Quiz | undefined {
  if (!entry || typeof entry !== 'object' || !('quiz' in entry) || !entry.quiz || typeof entry.quiz !== 'object' ||
    !('storageId' in entry) || typeof entry.storageId !== 'string') return undefined;
  return validateQuiz({
    ...entry.quiz,
    id: entry.storageId,
    ...('createdAt' in entry && typeof entry.createdAt === 'number' ? { createdAt: entry.createdAt } : {}),
    ...('updatedAt' in entry && typeof entry.updatedAt === 'number' ? { updatedAt: entry.updatedAt } : {}),
    ...('pendingMediaUploads' in entry && Array.isArray(entry.pendingMediaUploads) ? { pendingMediaUploads: entry.pendingMediaUploads } : {}),
  }).quiz;
}

function quizToRecord(quiz: Quiz, now = Date.now()): StoredQuizEntry {
  return {
    storageId: quiz.id,
    createdAt: quiz.createdAt ?? now,
    updatedAt: quiz.updatedAt ?? now,
    ...(quiz.pendingMediaUploads?.length ? { pendingMediaUploads: quiz.pendingMediaUploads } : {}),
    quiz: toQuizPackage(quiz),
  };
}

function quizzesFromRecords(records: unknown[]): { quizzes: Quiz[]; unreadable: number } {
  const quizzes: Quiz[] = [];
  let unreadable = 0;
  for (const record of records) {
    const quiz = recordToQuiz(record);
    if (quiz) quizzes.push(quiz); else unreadable += 1;
  }
  quizzes.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  return { quizzes, unreadable };
}

/** Reads the older localStorage library with its pictures put back (they were kept as references into the image store). */
async function readLegacyLibrary(): Promise<{ quizzes: Quiz[]; lostPictures: number; complete: boolean } | null> {
  let raw: string | null = null;
  try { raw = localStorage.getItem(CUSTOM_QUIZZES_KEY); } catch { return null; }
  if (raw === null) return null;
  const refs = raw.match(/tqimg:[0-9a-f]+-[0-9a-f]+/g);
  if (refs?.length) {
    try { await getImages(refs); } catch { /* IndexedDB image store unavailable: those pictures count as lost below */ }
  }
  const quizzes = readCustomQuizzes();
  const lostPictures = pendingRefs.size;
  pendingRefs.clear();
  let entryCount = quizzes.length;
  try { const parsed: unknown = JSON.parse(raw); entryCount = Array.isArray(parsed) ? parsed.length : -1; } catch { entryCount = -1; }
  // Entries that could not be read were copied to a backup key by readCustomQuizzes; only then is the original expendable.
  const complete = entryCount === quizzes.length || localStorage.getItem(CUSTOM_QUIZZES_BACKUP_KEY) === raw;
  return { quizzes, lostPictures, complete };
}

/**
 * Copies the older localStorage library into IndexedDB. The old data is removed only after the new copy was read
 * back and compared; on any problem it stays where it was and the app keeps working from it.
 */
async function migrateLegacyLibrary(database: IDBDatabase): Promise<'none' | 'migrated' | 'failed'> {
  const legacy = await readLegacyLibrary();
  if (!legacy) return 'none';
  const existing = new Set((await readAllRecords(database)).flatMap((record) => record && typeof record === 'object' && 'storageId' in record && typeof record.storageId === 'string' ? [record.storageId] : []));
  const fresh = legacy.quizzes.filter((quiz) => !existing.has(quiz.id));
  const stamp = Date.now();
  // Entries saved by old versions may lack a creation time; keep their order by giving each a later one.
  const records = fresh.map((quiz, index) => quizToRecord({ ...quiz, createdAt: quiz.createdAt ?? stamp + index }));
  try {
    if (records.length) {
      const transaction = database.transaction(LIBRARY_STORE, 'readwrite');
      for (const record of records) transaction.objectStore(LIBRARY_STORE).put(record);
      await done(transaction);
    }
    const stored = new Map((await readAllRecords(database)).flatMap((record) => record && typeof record === 'object' && 'storageId' in record && typeof record.storageId === 'string' ? [[record.storageId, record] as const] : []));
    const verified = records.every((record) => {
      const copy = stored.get(record.storageId);
      return copy !== undefined && JSON.stringify(copy) === JSON.stringify(record);
    }) && legacy.quizzes.every((quiz) => stored.has(quiz.id));
    if (!verified) return 'failed';
  } catch {
    return 'failed';
  }
  if (legacy.lostPictures) state.notices.push({ key: 'imagesMissing', values: { count: legacy.lostPictures }, tone: 'warning' });
  if (!legacy.complete) {
    state.notices.push({ key: 'libraryUnreadableKept', tone: 'warning' });
    return 'migrated'; // the original stays in localStorage, next to its backup
  }
  try { localStorage.removeItem(CUSTOM_QUIZZES_KEY); } catch { /* it is merged by id next time, nothing is duplicated */ }
  return 'migrated';
}

/** Loads the library into memory (migrating older data first). Never rejects: the worst case is the localStorage fallback. */
export async function initLibrary(): Promise<Quiz[]> {
  state.notices = [];
  try {
    const database = await openDatabase();
    database.onversionchange = () => database.close();
    const outcome = await migrateLegacyLibrary(database);
    if (outcome === 'failed') {
      database.close();
      state.notices.push({ key: 'libraryMigrationFailed', tone: 'error' });
      return await loadFromLocalStorage();
    }
    const { quizzes, unreadable } = quizzesFromRecords(await readAllRecords(database));
    if (unreadable) state.notices.push({ key: 'libraryRecordsUnreadable', values: { count: unreadable }, tone: 'warning' });
    state.backend = 'indexeddb';
    state.database = database;
    state.knownIds = new Set(quizzes.map((quiz) => quiz.id));
    initial = quizzes;
    listenForChanges();
    return quizzes;
  } catch (error) {
    console.warn('IndexedDB is not available for the quiz library; using localStorage.', error);
    return loadFromLocalStorage();
  }
}

async function loadFromLocalStorage(): Promise<Quiz[]> {
  state.backend = 'localStorage';
  state.database = undefined;
  const legacy = await readLegacyLibrary();
  initial = legacy?.quizzes ?? [];
  if (legacy?.lostPictures) state.notices.push({ key: 'imagesMissing', values: { count: legacy.lostPictures }, tone: 'warning' });
  return initial;
}

/** Re-reads the library from the store (another tab changed it). */
async function reload(): Promise<Quiz[] | null> {
  try {
    if (state.backend === 'indexeddb' && state.database) {
      const { quizzes } = quizzesFromRecords(await readAllRecords(state.database));
      state.knownIds = new Set(quizzes.map((quiz) => quiz.id));
      return quizzes;
    }
    return (await readLegacyLibrary())?.quizzes ?? [];
  } catch {
    return null;
  }
}

const listeners = new Set<(quizzes: Quiz[]) => void>();
let channel: BroadcastChannel | null = null;

function listenForChanges(): void {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel(CHANGES_CHANNEL);
  channel.onmessage = () => { void reload().then((quizzes) => { if (quizzes) listeners.forEach((listener) => listener(quizzes)); }); };
}

/** Calls back when another tab saved or deleted quizzes, so the next save here does not overwrite those changes. */
export function subscribeLibraryChanges(listener: (quizzes: Quiz[]) => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (state.backend === 'localStorage' && (event.key === CUSTOM_QUIZZES_KEY || event.key === null)) {
      void reload().then((quizzes) => { if (quizzes) listener(quizzes); });
    }
  };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

async function writeToDatabase(database: IDBDatabase, quizzes: Quiz[], touched: Set<string>): Promise<void> {
  const transaction = database.transaction(LIBRARY_STORE, 'readwrite');
  const store = transaction.objectStore(LIBRARY_STORE);
  const present = new Set(quizzes.map((quiz) => quiz.id));
  const now = Date.now();
  for (const quiz of quizzes) {
    if (touched.has(quiz.id) || !state.knownIds.has(quiz.id)) store.put(quizToRecord(quiz, now));
  }
  for (const id of state.knownIds) if (!present.has(id)) store.delete(id);
  await done(transaction);
  state.knownIds = present;
}

/** Inline pictures (the old library kept them as references into a separate store); everything is rewritten. */
function writeToLocalStorage(quizzes: Quiz[]): void {
  const now = Date.now();
  localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(quizzes.map((quiz) => quizToRecord(quiz, now))));
}

/**
 * Saves the whole library state. Only quizzes in `touchedIds` (and new ones) are rewritten; quizzes that are gone
 * are removed. Saves run one after another. Resolves false when the storage refuses (quota, blocked).
 */
export function saveLibrary(quizzes: Quiz[], touchedIds: Iterable<string> = []): Promise<boolean> {
  const touched = new Set(touchedIds);
  const run = async (): Promise<boolean> => {
    try {
      if (state.backend === 'indexeddb' && state.database) await writeToDatabase(state.database, quizzes, touched);
      else writeToLocalStorage(quizzes);
    } catch (error) {
      console.warn('Could not store the quiz library.', error);
      return false;
    }
    if (quizzes.length > 0) void requestPersistentStorage();
    try { channel?.postMessage('changed'); } catch { /* the other tabs find out on their next load */ }
    return true;
  };
  const result = writeQueue.then(run, run);
  writeQueue = result;
  return result;
}

/** Test hook: forget the loaded state. */
export function resetLibraryForTests(): void {
  state.backend = 'localStorage'; state.database?.close(); state.database = undefined; state.knownIds = new Set(); state.notices = [];
  initial = null; writeQueue = Promise.resolve(); channel?.close(); channel = null; listeners.clear();
}
