import type { Quiz } from '../domain';

/**
 * Upload references inside an imported file point at another browser's IndexedDB, so they are
 * meaningless here (and could collide with a different quiz's media). Drop them all; the import
 * then re-creates pending uploads or attaches the bundled files itself.
 */
export function withoutForeignUploads(quiz: Quiz): Quiz {
  const { pendingMediaUploads: _pending, ...rest } = quiz;
  return {
    ...rest,
    questions: quiz.questions.map((question) => question.uploadedMediaId === undefined ? question : { ...question, uploadedMediaId: undefined }),
  };
}

export function ownEntry<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}
