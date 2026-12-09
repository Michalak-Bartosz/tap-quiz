import { CUSTOM_QUIZZES_KEY } from '../domain';

/**
 * Quiz pictures are embedded as Data URLs (up to 2 MiB each), which exhausts localStorage's ~5 MB
 * after a handful of pictures. The library keeps only a short reference (`tqimg:<id>`) in localStorage
 * and the picture itself lives in IndexedDB. In memory a quiz always carries the full Data URL, so
 * the Host, Players, practice and exports are unaware of any of this.
 */
export const IMAGE_REF_PREFIX = 'tqimg:';
export const IMAGE_DB_NAME = 'tapquiz_images_v1';
const IMAGE_STORE = 'images';

export const isImageRef = (value: unknown): value is string => typeof value === 'string' && value.startsWith(IMAGE_REF_PREFIX);
export const isImageDataUrl = (value: unknown): value is string => typeof value === 'string' && value.startsWith('data:image/');

/** Content-addressed id: identical pictures (duplicated quizzes) share one record. Two FNV-1a variants plus the length. */
export function imageRefFor(dataUrl: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ dataUrl.length;
  for (let i = 0; i < dataUrl.length; i += 1) {
    const code = dataUrl.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b + code + 0x9e3779b9, 0x85ebca6b) >>> 0;
    b = (b ^ (b >>> 13)) >>> 0;
  }
  return `${IMAGE_REF_PREFIX}${a.toString(16)}${b.toString(16)}-${dataUrl.length.toString(16)}`;
}

/** Pictures the library refers to that have not been read from IndexedDB yet: `quizId:questionId` -> reference. */
export const pendingRefs = new Map<string, string>();

/** Data URLs by reference, so a picture that was just saved or loaded is never read twice. */
const cache = new Map<string, string>();
/** References known to be in IndexedDB, so a save only writes pictures that are new. */
const stored = new Set<string>();
let usable = typeof indexedDB !== 'undefined';
let databasePromise: Promise<IDBDatabase> | undefined;

/** False once IndexedDB proved unavailable or refused a write; the library then keeps pictures inline. */
export const imageStoreUsable = (): boolean => usable;
export const markImageStoreUnusable = (): void => { usable = false; };
export const cachedImage = (ref: string): string | undefined => cache.get(ref);
export const rememberImage = (ref: string, dataUrl: string): void => { cache.set(ref, dataUrl); };

function openDatabase(): Promise<IDBDatabase> {
  if (!usable) return Promise.reject(new Error('IndexedDB is not available.'));
  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const request = indexedDB.open(IMAGE_DB_NAME, 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(IMAGE_STORE)) request.result.createObjectStore(IMAGE_STORE, { keyPath: 'id' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Could not open the image store.'));
        request.onblocked = () => reject(new Error('The image store is blocked by another tab.'));
      } catch (error) { reject(error instanceof Error ? error : new Error(String(error))); }
    }).catch((error: unknown) => { databasePromise = undefined; usable = false; throw error; });
  }
  return databasePromise as Promise<IDBDatabase>;
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Image store failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Image store was interrupted.'));
  });
}

/** Writes pictures that are not stored yet. Rejects (and marks the store unusable) when IndexedDB refuses. */
export async function putImages(images: ReadonlyMap<string, string>): Promise<void> {
  const fresh = [...images].filter(([ref]) => !stored.has(ref));
  if (!fresh.length) return;
  try {
    const database = await openDatabase();
    const transaction = database.transaction(IMAGE_STORE, 'readwrite');
    const store = transaction.objectStore(IMAGE_STORE);
    for (const [ref, dataUrl] of fresh) store.put({ id: ref, dataUrl, createdAt: Date.now() });
    await finished(transaction);
    for (const [ref] of fresh) stored.add(ref);
  } catch (error) {
    usable = false;
    throw error;
  }
}

/** Reads pictures by reference; unknown references are simply absent from the result. */
export async function getImages(refs: Iterable<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const wanted = [...new Set(refs)];
  const missing = wanted.filter((ref) => {
    const hit = cache.get(ref);
    if (hit !== undefined) result.set(ref, hit);
    return hit === undefined;
  });
  if (!missing.length) return result;
  const database = await openDatabase();
  const transaction = database.transaction(IMAGE_STORE, 'readonly');
  const store = transaction.objectStore(IMAGE_STORE);
  await Promise.all(missing.map((ref) => new Promise<void>((resolve, reject) => {
    const request = store.get(ref) as IDBRequest<{ id: string; dataUrl: string } | undefined>;
    request.onsuccess = () => {
      if (request.result && isImageDataUrl(request.result.dataUrl)) {
        cache.set(ref, request.result.dataUrl);
        stored.add(ref);
        result.set(ref, request.result.dataUrl);
      }
      resolve();
    };
    request.onerror = () => reject(request.error ?? new Error('Could not read a picture.'));
  })));
  return result;
}

/** References still present in the saved library text (this tab's or another tab's). */
export function referencedImageRefs(): Set<string> {
  try {
    return new Set(localStorage.getItem(CUSTOM_QUIZZES_KEY)?.match(/tqimg:[0-9a-f]+-[0-9a-f]+/g) ?? []);
  } catch { return new Set(); }
}

let cleanup: Promise<void> = Promise.resolve();
/** Deletes pictures no saved quiz refers to any more. Runs one at a time and re-reads the library when it runs. */
export function collectUnusedImages(): Promise<void> {
  cleanup = cleanup.then(async () => {
    if (!usable) return;
    const database = await openDatabase();
    const ids = await new Promise<string[]>((resolve, reject) => {
      const request = database.transaction(IMAGE_STORE, 'readonly').objectStore(IMAGE_STORE).getAllKeys();
      request.onsuccess = () => resolve(request.result.map(String));
      request.onerror = () => reject(request.error ?? new Error('Could not list pictures.'));
    });
    const used = referencedImageRefs();
    const unused = ids.filter((id) => !used.has(id));
    if (!unused.length) return;
    const transaction = database.transaction(IMAGE_STORE, 'readwrite');
    for (const id of unused) { transaction.objectStore(IMAGE_STORE).delete(id); stored.delete(id); cache.delete(id); }
    await finished(transaction);
  }).catch((error: unknown) => { console.warn('Could not clean up saved pictures.', error); });
  return cleanup;
}

/** Test hook: forget every in-memory fact about the store. */
export function resetImageStoreForTests(): void {
  cache.clear(); stored.clear(); databasePromise = undefined; usable = typeof indexedDB !== 'undefined';
}

/**
 * Library entries ready for localStorage: Data URL pictures are swapped for references (and collected
 * in `images` for IndexedDB). Questions whose picture is still being loaded keep their reference.
 */
export function externalizeImages<Q extends { id: string; imageUrl?: string }>(
  quizId: string, questions: Q[], images: Map<string, string>, enabled: boolean,
): Q[] {
  return questions.map((question) => {
    if (!question.imageUrl) {
      const pending = pendingRefs.get(`${quizId}:${question.id}`);
      return pending ? { ...question, imageUrl: pending } : question;
    }
    if (!enabled || !isImageDataUrl(question.imageUrl)) return question;
    const ref = imageRefFor(question.imageUrl);
    images.set(ref, question.imageUrl);
    cache.set(ref, question.imageUrl);
    return { ...question, imageUrl: ref };
  });
}

/** Used by the library reader: returns the Data URL for a reference, or notes it as pending and returns undefined. */
export function resolveRef(quizId: string, questionId: string, ref: string): string | undefined {
  const hit = cache.get(ref);
  if (hit !== undefined) return hit;
  pendingRefs.set(`${quizId}:${questionId}`, ref);
  return undefined;
}

/**
 * Loads every picture the saved library refers to before the app first renders, so quizzes are complete
 * from the start (an editor opened on a half-loaded quiz would save it without its picture).
 * Gives up quietly after a moment; the library then loads the rest in the background.
 */
export async function preloadStoredImages(timeoutMs = 3000): Promise<void> {
  const refs = referencedImageRefs();
  if (!refs.size) return;
  await Promise.race([
    getImages(refs).then(() => undefined, () => undefined),
    new Promise<void>((resolve) => { setTimeout(resolve, timeoutMs); }),
  ]);
}
