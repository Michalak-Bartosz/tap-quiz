import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUSTOM_QUIZZES_KEY, validateQuiz, type Quiz } from '../domain';
import { CUSTOM_QUIZZES_BACKUP_KEY } from './storage';
import { putImages, resetImageStoreForTests, imageRefFor } from './imageStore';
import { initLibrary, libraryBackend, resetLibraryForTests, saveLibrary, takeLibraryNotices, LIBRARY_DB_NAME } from './libraryStore';

const store = new Map<string, string>();
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

const question = (id: string, extra: object = {}) => ({ id, text: `Q ${id}`, options: ['a', 'b'], correctOptionIndex: 0, ...extra });
const entry = (storageId: string, questions: object[] = [question('q1')]) => ({ storageId, createdAt: 1, updatedAt: 1, quiz: { title: `Quiz ${storageId}`, description: '', questions } });
const quizOf = (id: string): Quiz => {
  const quiz = validateQuiz({ ...entry(id).quiz, id }).quiz;
  if (!quiz) throw new Error('fixture invalid');
  return quiz;
};

beforeEach(async () => {
  store.clear();
  resetImageStoreForTests();
  resetLibraryForTests();
  await new Promise<void>((resolve) => { const request = indexedDB.deleteDatabase(LIBRARY_DB_NAME); request.onsuccess = () => resolve(); request.onerror = () => resolve(); });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('library migration from localStorage', () => {
  it('moves quizzes (with their pictures) to IndexedDB and then drops the old copy', async () => {
    const ref = imageRefFor(PNG);
    await putImages(new Map([[ref, PNG]]));
    resetImageStoreForTests();
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([entry('one', [question('q1', { imageUrl: ref })]), entry('two')]));
    const quizzes = await initLibrary();
    expect(libraryBackend()).toBe('indexeddb');
    expect(quizzes.map((quiz) => quiz.id)).toEqual(['one', 'two']);
    expect(quizzes[0].questions[0].imageUrl).toBe(PNG);
    expect(store.has(CUSTOM_QUIZZES_KEY)).toBe(false);
    expect(takeLibraryNotices()).toEqual([]);
    // A fresh start reads it from IndexedDB alone.
    resetLibraryForTests();
    expect((await initLibrary()).map((quiz) => quiz.id)).toEqual(['one', 'two']);
  });

  it('keeps the old data and keeps working from it when IndexedDB refuses the copy', async () => {
    const raw = JSON.stringify([entry('one')]);
    store.set(CUSTOM_QUIZZES_KEY, raw);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    const quizzes = await initLibrary();
    put.mockRestore();
    expect(libraryBackend()).toBe('localStorage');
    expect(quizzes.map((quiz) => quiz.id)).toEqual(['one']);
    expect(store.get(CUSTOM_QUIZZES_KEY)).toBe(raw);
    expect(takeLibraryNotices().map((notice) => notice.key)).toContain('libraryMigrationFailed');
    // The next start tries again and succeeds.
    resetLibraryForTests();
    await initLibrary();
    expect(libraryBackend()).toBe('indexeddb');
    expect(store.has(CUSTOM_QUIZZES_KEY)).toBe(false);
  });

  it('does not duplicate quizzes when the old key shows up again', async () => {
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([entry('one')]));
    await initLibrary();
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([entry('one'), entry('two')]));
    resetLibraryForTests();
    expect((await initLibrary()).map((quiz) => quiz.id).sort()).toEqual(['one', 'two']);
  });

  it('keeps the original when some entries could not be read and the backup could not be written', async () => {
    const raw = JSON.stringify([entry('one'), { nonsense: true }]);
    store.set(CUSTOM_QUIZZES_KEY, raw);
    const set = store.set.bind(store);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { if (k === CUSTOM_QUIZZES_BACKUP_KEY) throw new DOMException('full', 'QuotaExceededError'); set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() { return store.size; },
    });
    const quizzes = await initLibrary();
    expect(quizzes.map((quiz) => quiz.id)).toEqual(['one']);
    expect(store.get(CUSTOM_QUIZZES_KEY)).toBe(raw);
    expect(takeLibraryNotices().map((notice) => notice.key)).toContain('libraryUnreadableKept');
  });

  it('removes the old copy after backing up unreadable entries', async () => {
    const raw = JSON.stringify([entry('one'), { nonsense: true }]);
    store.set(CUSTOM_QUIZZES_KEY, raw);
    await initLibrary();
    expect(store.get(CUSTOM_QUIZZES_BACKUP_KEY)).toBe(raw);
    expect(store.has(CUSTOM_QUIZZES_KEY)).toBe(false);
  });

  it('reports pictures that cannot be found', async () => {
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([entry('one', [question('q1', { imageUrl: 'tqimg:dead-1' })])]));
    const quizzes = await initLibrary();
    expect(quizzes[0].questions[0].imageUrl).toBeUndefined();
    expect(takeLibraryNotices()).toContainEqual(expect.objectContaining({ key: 'imagesMissing', values: { count: 1 } }));
  });
});

describe('saving the library', () => {
  it('stores, updates and deletes quizzes', async () => {
    await initLibrary();
    const a = quizOf('a'); const b = quizOf('b');
    expect(await saveLibrary([a, b], ['a', 'b'])).toBe(true);
    const renamed = { ...a, title: 'Renamed' };
    expect(await saveLibrary([renamed, b], ['a'])).toBe(true);
    expect(await saveLibrary([renamed], [])).toBe(true);
    resetLibraryForTests();
    const quizzes = await initLibrary();
    expect(quizzes.map((quiz) => [quiz.id, quiz.title])).toEqual([['a', 'Renamed']]);
  });

  it('resolves false instead of throwing when the storage is full', async () => {
    await initLibrary();
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(await saveLibrary([quizOf('a')], ['a'])).toBe(false);
    put.mockRestore();
    expect(await saveLibrary([quizOf('a')], ['a'])).toBe(true);
  });

  it('keeps pictures larger than the localStorage limit', async () => {
    await initLibrary();
    const big = `data:image/png;base64,${'A'.repeat(1_900_000)}`;
    const base = quizOf('big');
    const quiz = { ...base, questions: ['q1', 'q2', 'q3', 'q4'].map((id) => ({ ...base.questions[0], id, imageUrl: big })) };
    expect(await saveLibrary([quiz], ['big'])).toBe(true);
    resetLibraryForTests();
    const loaded = await initLibrary();
    expect(loaded[0].questions.map((item) => item.imageUrl)).toEqual([big, big, big, big]);
  });
});

describe('without IndexedDB', () => {
  it('falls back to localStorage for loading and saving', async () => {
    vi.stubGlobal('indexedDB', undefined);
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([entry('one')]));
    expect((await initLibrary()).map((quiz) => quiz.id)).toEqual(['one']);
    expect(libraryBackend()).toBe('localStorage');
    expect(await saveLibrary([quizOf('one'), quizOf('two')], ['two'])).toBe(true);
    expect(JSON.parse(store.get(CUSTOM_QUIZZES_KEY) ?? '[]')).toHaveLength(2);
  });
});
