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

/** Best effort: a draft is a convenience, so a full storage must never interrupt editing. */
export function writeEditorDraft(quiz: Quiz): void {
  try {
    localStorage.setItem(PREFIX + quiz.id, JSON.stringify({ quiz, savedAt: Date.now() } satisfies EditorDraft));
  } catch { /* quota or private mode */ }
}

export function clearEditorDraft(quizId: string): void {
  try { localStorage.removeItem(PREFIX + quizId); } catch { /* ignore */ }
}
