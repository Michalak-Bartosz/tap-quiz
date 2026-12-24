import type { Quiz } from '../domain';
import { externalizeImages, imageStoreUsable, markImageStoreUnusable, reportImageStoreProblem, restoreImages, storeImagesInBackground } from '../app/imageStore';
import { isKeyVolatile } from '../app/resilientStorage';

const PREFIX = 'tapquiz_editor_draft_v1:';

export type EditorDraft = { quiz: Quiz; savedAt: number };

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** A draft is untrusted input (old schema, hand-edited, half-written): the editor assumes this shape, so reject anything else. */
function looksLikeQuiz(value: unknown): value is Quiz {
  if (!isRecord(value) || typeof value.title !== 'string' || typeof value.description !== 'string' || !Array.isArray(value.questions)) return false;
  return value.questions.every((question) => isRecord(question) && typeof question.id === 'string' && typeof question.text === 'string' &&
    Array.isArray(question.options) && question.options.every((option) => typeof option === 'string'));
}

export function readEditorDraft(quizId: string): EditorDraft | null {
  try {
    const raw = localStorage.getItem(PREFIX + quizId);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.savedAt !== 'number' || !looksLikeQuiz(parsed.quiz)) return null;
    // The key decides which quiz a draft belongs to; a mismatching id inside must never redirect a save to another quiz.
    return { quiz: { ...parsed.quiz, id: quizId, questions: restoreImages(parsed.quiz.questions) }, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

/**
 * Best effort: a draft is a convenience, so a full storage must never interrupt editing. Returns whether it was stored
 * for good: the app's storage keeps what the browser refuses in memory, and such a draft would not survive a reload.
 * Pictures are kept in IndexedDB (the draft holds references); if that fails the draft is rewritten with them inline.
 */
export function writeEditorDraft(quiz: Quiz): boolean {
  const save = (useStore: boolean): { images: Map<string, string>; kept: boolean } | null => {
    const images = new Map<string, string>();
    const questions = externalizeImages(quiz.id, quiz.questions, images, useStore, false);
    try {
      localStorage.setItem(PREFIX + quiz.id, JSON.stringify({ quiz: { ...quiz, questions }, savedAt: Date.now() } satisfies EditorDraft));
      return { images, kept: !isKeyVolatile(localStorage, PREFIX + quiz.id) };
    } catch {
      return null; // quota or private mode
    }
  };
  const useStore = imageStoreUsable();
  const saved = save(useStore);
  if (!saved) return false;
  storeImagesInBackground(saved.images, () => { markImageStoreUnusable(); reportImageStoreProblem(save(false)?.kept ? 'inline' : 'unsaved'); });
  return saved.kept;
}

export function clearEditorDraft(quizId: string): void {
  try { localStorage.removeItem(PREFIX + quizId); } catch { /* ignore */ }
}

/** Held by the tab that has a quiz open in its editor, so another tab does not take its draft for an abandoned one. */
export const EDITING_LOCK = 'tapquiz_editing:';

/** Ids of the quizzes open in an editor of some tab. */
export async function openDraftIds(): Promise<string[]> {
  const held = (await navigator.locks?.query().catch(() => undefined))?.held ?? [];
  return held.flatMap((lock) => (lock.name?.startsWith(EDITING_LOCK) ? [lock.name.slice(EDITING_LOCK.length)] : []));
}

/** Id of an autosaved draft of a quiz that was never saved, so "Create quiz" can offer to restore it after a reload. */
export function findOrphanDraftId(knownQuizIds: Iterable<string>): string | null {
  try {
    const known = new Set(knownQuizIds);
    let newest: { id: string; savedAt: number } | null = null;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(PREFIX)) continue;
      const id = key.slice(PREFIX.length);
      if (known.has(id)) continue;
      const draft = readEditorDraft(id);
      if (draft && (!newest || draft.savedAt > newest.savedAt)) newest = { id, savedAt: draft.savedAt };
    }
    return newest?.id ?? null;
  } catch {
    return null;
  }
}
