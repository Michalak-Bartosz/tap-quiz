import type { Quiz } from '../domain';

const PREFIX = 'tapquiz_editor_draft_v1:';

export type EditorDraft = { quiz: Quiz; savedAt: number };

export function readEditorDraft(quizId: string): EditorDraft | null {
  try {
    const raw = localStorage.getItem(PREFIX + quizId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EditorDraft;
    return parsed && typeof parsed.savedAt === 'number' && parsed.quiz && Array.isArray(parsed.quiz.questions) ? parsed : null;
  } catch {
    return null;
  }
}

/** Best effort: a draft is a convenience, so a full storage must never interrupt editing. Returns whether it was stored. */
export function writeEditorDraft(quiz: Quiz): boolean {
  try {
    localStorage.setItem(PREFIX + quiz.id, JSON.stringify({ quiz, savedAt: Date.now() } satisfies EditorDraft));
    return true;
  } catch {
    return false; // quota or private mode
  }
}

export function clearEditorDraft(quizId: string): void {
  try { localStorage.removeItem(PREFIX + quizId); } catch { /* ignore */ }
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
