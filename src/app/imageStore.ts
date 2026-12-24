
/**
 * Quiz pictures are embedded as Data URLs (up to 2 MiB each), which exhausts localStorage's ~5 MB
 * after a handful of pictures. The library keeps only a short reference (`tqimg:<id>`) in localStorage
 * and the picture itself lives in IndexedDB. In memory a quiz always carries the full Data URL, so
 * the Host, Players, practice and exports are unaware of any of this.
 */
const IMAGE_REF_PREFIX = 'tqimg:';
const IMAGE_DB_NAME = 'tapquiz_images_v1';
const IMAGE_STORE = 'images';

export const isImageRef = (value: unknown): value is string => typeof value === 'string' && value.startsWith(IMAGE_REF_PREFIX);
const isImageDataUrl = (value: unknown): value is string => typeof value === 'string' && value.startsWith('data:image/');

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
let usable = typeof indexedDB !== 'undefined';
let databasePromise: Promise<IDBDatabase> | undefined;

/** False once IndexedDB proved unavailable or refused a write; the library then keeps pictures inline. */
export const imageStoreUsable = (): boolean => usable;
export const markImageStoreUnusable = (): void => { usable = false; };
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

/**
 * Writes the pictures the store does not hold and returns how many it wrote. The database is asked every time: the
 * cleanup of another tab may have removed what this one wrote earlier. Rejects (and marks the store unusable) when
 * IndexedDB refuses.
 */
export async function putImages(images: ReadonlyMap<string, string>): Promise<number> {
  if (!images.size) return 0;
  try {
    const database = await openDatabase();
    const transaction = database.transaction(IMAGE_STORE, 'readwrite');
    const store = transaction.objectStore(IMAGE_STORE);
    let written = 0;
    for (const [ref, dataUrl] of images) {
      const known = store.getKey(ref);
      known.onsuccess = () => {
        if (known.result !== undefined) return;
        store.put({ id: ref, dataUrl, createdAt: Date.now() });
        written += 1;
      };
    }
    await finished(transaction);
    return written;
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
        result.set(ref, request.result.dataUrl);
      }
      resolve();
    };
    request.onerror = () => reject(request.error ?? new Error('Could not read a picture.'));
  })));
  return result;
}

/** References still present in anything TapQuiz saved in localStorage (library, editor drafts, Host session; this tab or another). */
export function referencedImageRefs(): Set<string> {
  const refs = new Set<string>();
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith('tapquiz_')) continue;
      for (const ref of localStorage.getItem(key)?.match(/tqimg:[0-9a-f]+-[0-9a-f]+/g) ?? []) refs.add(ref);
    }
  } catch { /* storage unreadable: nothing is referenced as far as we can tell */ }
  return refs;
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
    for (const id of unused) { transaction.objectStore(IMAGE_STORE).delete(id); cache.delete(id); }
    await finished(transaction);
  }).catch((error: unknown) => { console.warn('Could not clean up saved pictures.', error); });
  return cleanup;
}

/** Test hook: forget every in-memory fact about the store. */
export function resetImageStoreForTests(): void {
  cache.clear(); databasePromise = undefined; usable = typeof indexedDB !== 'undefined';
}

/**
 * Library entries ready for localStorage: Data URL pictures are swapped for references (and collected
 * in `images` for IndexedDB). Questions whose picture is still being loaded keep their reference.
 */
export function externalizeImages<Q extends { id: string; imageUrl?: string }>(
  quizId: string, questions: Q[], images: Map<string, string>, enabled: boolean, usePending = true,
): Q[] {
  return questions.map((question) => {
    if (!question.imageUrl) {
      const pending = usePending ? pendingRefs.get(`${quizId}:${question.id}`) : undefined;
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

/**
 * For records that are only a convenience copy (editor drafts, a saved Host session): puts the Data URLs back
 * in place of references. A picture that cannot be found is dropped rather than failing the whole record.
 */
export function restoreImages<Q extends { imageUrl?: string }>(questions: Q[]): Q[] {
  return questions.map((question) => {
    if (!isImageRef(question.imageUrl)) return question;
    const { imageUrl, ...rest } = question;
    const data = cache.get(imageUrl);
    return (data === undefined ? rest : { ...rest, imageUrl: data }) as Q;
  });
}

export type ImageStoreProblem = 'inline' | 'unsaved';
const problemListeners = new Set<(problem: ImageStoreProblem) => void>();
/** The app listens here and tells the person once: pictures fell back to inline storage ('inline') or could not be kept at all ('unsaved'). */
export function onImageStoreProblem(listener: (problem: ImageStoreProblem) => void): () => void {
  problemListeners.add(listener);
  return () => { problemListeners.delete(listener); };
}
export const reportImageStoreProblem = (problem: ImageStoreProblem): void => { problemListeners.forEach((listener) => listener(problem)); };

/** Writes pictures to IndexedDB after a localStorage record that refers to them; `onFail` keeps them inline instead. */
export function storeImagesInBackground(images: Map<string, string>, onFail: () => void): void {
  if (!images.size) return;
  void putImages(images).then((written) => (written ? collectUnusedImages() : undefined)).catch(onFail);
}
