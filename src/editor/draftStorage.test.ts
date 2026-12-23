import { afterEach, describe, expect, it, vi } from 'vitest';
import { resilientStorageFor } from '../app/resilientStorage';
import { DEFAULT_DEMO_QUIZ } from '../domain';
import { writeEditorDraft } from './draftStorage';

describe('writeEditorDraft', () => {
  afterEach(() => vi.restoreAllMocks());
  it('reports whether the draft was stored', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => { store.set(k, v); }, getItem: (k: string) => store.get(k) ?? null, removeItem: () => {}, key: () => null, length: 0 });
    const quiz = DEFAULT_DEMO_QUIZ;
    expect(writeEditorDraft(quiz)).toBe(true);
    vi.stubGlobal('localStorage', { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } });
    expect(writeEditorDraft(quiz)).toBe(false);
    // The app's storage takes what the browser refuses into memory: such a draft is not stored either.
    vi.stubGlobal('localStorage', resilientStorageFor(null));
    expect(writeEditorDraft(quiz)).toBe(false);
    vi.unstubAllGlobals();
  });
});
