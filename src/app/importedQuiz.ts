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

/**
 * Finds a manifest path inside an unzipped package. People often re-zip the exported folder, which
 * nests everything one level down (`my-quiz/quiz.json`, `my-quiz/media/q1.mp3`), so a path is also
 * looked up under the folder that holds the quiz file. Backslashes and a leading `./` are tolerated.
 */
export function findArchiveEntry<T>(files: Record<string, T>, quizPath: string, path: string): T | undefined {
  const clean = path.replace(/\\/g, '/').replace(/^\.\//, '');
  const slash = quizPath.lastIndexOf('/');
  const folder = slash >= 0 ? quizPath.slice(0, slash + 1) : '';
  return ownEntry(files, clean) ?? (folder ? ownEntry(files, folder + clean) : undefined);
}
