import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUSTOM_QUIZZES_KEY } from '../domain';
import { readCustomQuizzes } from './storage';
import {
  collectUnusedImages, externalizeImages, getImages, imageRefFor, isImageRef, pendingRefs, putImages,
  rememberImage, resetImageStoreForTests, imageStoreUsable,
} from './imageStore';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  resetImageStoreForTests();
  pendingRefs.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  });
});
afterEach(() => vi.unstubAllGlobals());

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

describe('image references', () => {
  it('are stable, content addressed and recognisable', () => {
    expect(imageRefFor(PNG)).toBe(imageRefFor(PNG));
    expect(imageRefFor(PNG)).not.toBe(imageRefFor(GIF));
    expect(isImageRef(imageRefFor(PNG))).toBe(true);
    expect(isImageRef(PNG)).toBe(false);
  });
  it('always match the pattern the cleanup searches for', () => {
    for (let i = 0; i < 300; i += 1) expect(imageRefFor(`data:image/png;base64,${'x'.repeat(i)}${i}`)).toMatch(/^tqimg:[0-9a-f]+-[0-9a-f]+$/);
  });
});

describe('externalizeImages', () => {
  const question = { id: 'q1', imageUrl: PNG };
  it('swaps Data URLs for references and collects them', () => {
    const images = new Map<string, string>();
    const [out] = externalizeImages('quiz', [question], images, true);
    expect(isImageRef(out.imageUrl)).toBe(true);
    expect(images.get(out.imageUrl!)).toBe(PNG);
  });
  it('keeps pictures inline when the store is off, and leaves http links alone', () => {
    const images = new Map<string, string>();
    expect(externalizeImages('quiz', [question], images, false)[0].imageUrl).toBe(PNG);
    expect(externalizeImages('quiz', [{ id: 'q2', imageUrl: 'https://e.com/a.png' }], images, true)[0].imageUrl).toBe('https://e.com/a.png');
    expect(images.size).toBe(0);
  });
  it('keeps the reference of a picture that has not been loaded yet', () => {
    pendingRefs.set('quiz:q1', 'tqimg:abc-1');
    expect(externalizeImages('quiz', [{ id: 'q1' }], new Map(), true)[0]).toEqual({ id: 'q1', imageUrl: 'tqimg:abc-1' });
  });
});

describe('IndexedDB round trip', () => {
  /** The store as another tab sees it, past this module's own memory. */
  const rawStore = async () => {
    const database = await new Promise<IDBDatabase>((resolve) => { const request = indexedDB.open('tapquiz_images_v1'); request.onsuccess = () => resolve(request.result); });
    return database.transaction('images', 'readwrite').objectStore('images');
  };
  const settled = <T>(request: IDBRequest<T>) => new Promise<T>((resolve) => { request.onsuccess = () => resolve(request.result); });

  it('writes a picture again after the cleanup of another tab removed it', async () => {
    const images = new Map([[imageRefFor(PNG), PNG]]);
    await putImages(images);
    await settled((await rawStore()).delete(imageRefFor(PNG)));
    expect(await putImages(images)).toBe(1);
    expect(await settled((await rawStore()).getKey(imageRefFor(PNG)))).toBe(imageRefFor(PNG));
    expect(await putImages(images)).toBe(0);
  });

  it('stores, reads back and cleans up unused pictures', async () => {
    const keep = imageRefFor(PNG);
    const drop = imageRefFor(GIF);
    await putImages(new Map([[keep, PNG], [drop, GIF]]));
    resetImageStoreForTests();
    const read = await getImages([keep, drop, 'tqimg:missing-0']);
    expect(read.get(keep)).toBe(PNG);
    expect(read.has('tqimg:missing-0')).toBe(false);
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([{ quiz: { questions: [{ imageUrl: keep }] } }]));
    await collectUnusedImages();
    resetImageStoreForTests();
    expect([...(await getImages([keep, drop])).keys()]).toEqual([keep]);
  });
});

describe('readCustomQuizzes with stored references', () => {
  const entry = (imageUrl: string) => [{
    storageId: 'a', createdAt: 1, updatedAt: 1,
    quiz: { title: 'T', description: '', language: 'en', questions: [{ id: 'q1', text: 'Question?', options: ['x', 'y'], correctOptionIndex: 0, imageUrl }] },
  }];
  it('notes unknown references as pending instead of dropping the quiz', () => {
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify(entry('tqimg:abc-1')));
    const quizzes = readCustomQuizzes();
    expect(quizzes).toHaveLength(1);
    expect(quizzes[0].questions[0].imageUrl).toBeUndefined();
    expect(pendingRefs.get('a:q1')).toBe('tqimg:abc-1');
  });
  it('fills in pictures that are already known', () => {
    rememberImage('tqimg:abc-1', PNG);
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify(entry('tqimg:abc-1')));
    expect(readCustomQuizzes()[0].questions[0].imageUrl).toBe(PNG);
    expect(pendingRefs.size).toBe(0);
  });
  it('still reads libraries that older versions saved with inline pictures', () => {
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify(entry(PNG)));
    expect(readCustomQuizzes()[0].questions[0].imageUrl).toBe(PNG);
  });
});

describe('when IndexedDB is unavailable', () => {
  it('rejects writes and reports the store as unusable', async () => {
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('denied'); } });
    await expect(putImages(new Map([[imageRefFor(PNG), PNG]]))).rejects.toThrow();
    expect(imageStoreUsable()).toBe(false);
  });
});

describe('drafts and the saved Host session keep pictures out of localStorage', () => {
  const quizWithPicture = (id: string) => ({
    id, title: 'T', description: '', language: 'en' as const,
    questions: [{ id: 'q1', text: 'Question?', options: ['x', 'y'], correctOptionIndex: 0, imageUrl: PNG, timeLimit: 20, pointsWeight: 1 }],
  });

  it('writes a draft with a reference and restores the picture', async () => {
    const { writeEditorDraft, readEditorDraft } = await import('../editor/draftStorage');
    expect(writeEditorDraft(quizWithPicture('d1') as never)).toBe(true);
    const raw = store.get('tapquiz_editor_draft_v1:d1') ?? '';
    expect(raw).toContain('tqimg:');
    expect(raw).not.toContain('data:image');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(readEditorDraft('d1')?.quiz.questions[0].imageUrl).toBe(PNG);
  });

  it('drops a draft picture that cannot be found instead of rejecting the draft', async () => {
    const { readEditorDraft } = await import('../editor/draftStorage');
    store.set('tapquiz_editor_draft_v1:d2', JSON.stringify({ savedAt: 1, quiz: { ...quizWithPicture('d2'), questions: [{ id: 'q1', text: 'Question?', options: ['x', 'y'], imageUrl: 'tqimg:ff-1' }] } }));
    expect(readEditorDraft('d2')?.quiz.questions[0].imageUrl).toBeUndefined();
  });

  it('keeps a draft picture inline when IndexedDB is unusable', async () => {
    const { writeEditorDraft } = await import('../editor/draftStorage');
    const { markImageStoreUnusable } = await import('./imageStore');
    markImageStoreUnusable();
    writeEditorDraft(quizWithPicture('d3') as never);
    expect(store.get('tapquiz_editor_draft_v1:d3')).toContain('data:image/png');
  });

  it('saves and reads back the Host session with its pictures', async () => {
    const { persistHostSession, readSavedHostSession } = await import('./storage');
    const { DEFAULT_DEMO_QUIZ } = await import('../domain');
    const quiz = { ...DEFAULT_DEMO_QUIZ, questions: DEFAULT_DEMO_QUIZ.questions.map((question, index) => index === 0 ? { ...question, imageUrl: PNG } : question) };
    const session = {
      roomId: '123e4567-e89b-42d3-a456-426614174000', roomKey: 'k', lastActiveTimestamp: Date.now(),
      snapshot: { phase: 'LOBBY' as const, quiz, questionIndex: 0, players: [], teams: [], teamMode: false, teamAssignment: 'AUTO' as const, scoringMode: 'DYNAMIC' as const, roundAnswers: 0 },
    };
    expect(persistHostSession(session)).toBe(true);
    const raw = store.get('tapquiz_host_session_v1') ?? '';
    expect(raw).toContain('tqimg:');
    expect(raw).not.toContain('data:image/png');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(readSavedHostSession()?.snapshot.quiz.questions[0].imageUrl).toBe(PNG);
  });

  it('counts pictures referenced by drafts and the Host session as in use', async () => {
    const { referencedImageRefs } = await import('./imageStore');
    store.set('tapquiz_editor_draft_v1:x', '{"imageUrl":"tqimg:aa-1"}');
    store.set('tapquiz_host_session_v1', '{"imageUrl":"tqimg:bb-2"}');
    store.set('other_app_key', '{"imageUrl":"tqimg:cc-3"}');
    expect([...referencedImageRefs()].sort()).toEqual(['tqimg:aa-1', 'tqimg:bb-2']);
  });
});
