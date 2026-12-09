import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUSTOM_QUIZZES_KEY, validateQuiz } from '../domain';
import { CUSTOM_QUIZZES_BACKUP_KEY, readCustomQuizzes } from '../app/storage';
import { findOrphanDraftId, readEditorDraft } from './draftStorage';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  });
});
afterEach(() => vi.unstubAllGlobals());

const question = { id: 'q1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 };
const draft = (quiz: unknown) => JSON.stringify({ quiz, savedAt: 1 });

describe('readEditorDraft on hostile drafts', () => {
  it('rejects drafts whose questions are not objects with the shape the editor needs', () => {
    store.set('tapquiz_editor_draft_v1:a', draft({ title: 't', description: '', questions: [null] }));
    store.set('tapquiz_editor_draft_v1:b', draft({ title: 't', description: '', questions: [{ id: 'x', text: 'y' }] }));
    store.set('tapquiz_editor_draft_v1:c', draft({ title: 5, description: '', questions: [question] }));
    for (const id of ['a', 'b', 'c']) expect(readEditorDraft(id)).toBeNull();
    expect(findOrphanDraftId([])).toBeNull();
  });

  it('pins the draft to the quiz it is stored for', () => {
    store.set('tapquiz_editor_draft_v1:mine', draft({ id: 'someone-else', title: 't', description: '', questions: [question] }));
    expect(readEditorDraft('mine')?.quiz.id).toBe('mine');
  });
});

describe('readCustomQuizzes on damaged libraries', () => {
  it('keeps a copy of text it cannot parse', () => {
    store.set(CUSTOM_QUIZZES_KEY, '[{"storageId":');
    expect(readCustomQuizzes()).toEqual([]);
    expect(store.get(CUSTOM_QUIZZES_BACKUP_KEY)).toBe('[{"storageId":');
  });

  it('keeps a copy when one entry is invalid and drops duplicate ids', () => {
    const good = { title: 't', questions: [question] };
    const raw = JSON.stringify([
      { storageId: 'one', createdAt: 1, updatedAt: 1, quiz: good },
      { storageId: 'one', createdAt: 1, updatedAt: 1, quiz: good },
      { storageId: 'bad', createdAt: 1, updatedAt: 1, quiz: { title: '', questions: [] } },
    ]);
    store.set(CUSTOM_QUIZZES_KEY, raw);
    expect(readCustomQuizzes().map((quiz) => quiz.id)).toEqual(['one']);
    expect(store.get(CUSTOM_QUIZZES_BACKUP_KEY)).toBe(raw);
  });

  it('leaves no backup for a healthy library', () => {
    store.set(CUSTOM_QUIZZES_KEY, JSON.stringify([{ storageId: 'one', createdAt: 1, updatedAt: 1, quiz: { title: 't', questions: [question] } }]));
    expect(readCustomQuizzes()).toHaveLength(1);
    expect(store.has(CUSTOM_QUIZZES_BACKUP_KEY)).toBe(false);
  });
});

describe('pointsWeight bounds', () => {
  it('rejects weights that would zero out or explode scores', () => {
    const make = (pointsWeight: number) => validateQuiz({ title: 't', questions: [{ ...question, pointsWeight }] }).quiz;
    expect(make(1e-9)).toBeUndefined();
    expect(make(1e9)).toBeUndefined();
    expect(make(0.5)).toBeDefined();
    expect(make(100)).toBeDefined();
  });
});
