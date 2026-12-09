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
