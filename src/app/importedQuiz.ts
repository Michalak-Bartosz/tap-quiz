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

/** ZIP files start with `PK` and a record signature; a renamed package is still a package. */
export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
    ((bytes[2] === 3 && bytes[3] === 4) || (bytes[2] === 5 && bytes[3] === 6));
}

/** Parses JSON text from a file; a leading byte-order mark (Windows editors add one) must not break it. */
export function parseJsonText(text: string): unknown {
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

/**
 * Picks the quiz file inside an unzipped package. A package re-zipped by Finder or Explorer nests everything in a
 * folder and (macOS) adds `__MACOSX/._quiz.json` resource forks, and alphabetical order puts `manifest.json` first,
 * so a plain "first .json" can pick the wrong file. `quiz.json` (at any depth) wins, then any other real JSON file.
 */
export function findQuizPath(paths: string[]): string | undefined {
  const real = paths.filter((path) => {
    const normal = path.replace(/\\/g, '/');
    const name = normal.slice(normal.lastIndexOf('/') + 1);
    return !normal.startsWith('__MACOSX/') && !name.startsWith('.') && !normal.endsWith('/');
  });
  const base = (path: string) => path.replace(/\\/g, '/').split('/').pop()!.toLowerCase();
  const byDepth = (a: string, b: string) => a.split('/').length - b.split('/').length;
  const quizJson = real.filter((path) => base(path) === 'quiz.json').sort(byDepth)[0];
  if (quizJson) return quizJson;
  return real.filter((path) => base(path).endsWith('.json') && base(path) !== 'manifest.json').sort(byDepth)[0];
}

/**
 * Imported quizzes get fresh ids, so importing the same file twice (or restoring a backup next to the original) would
 * leave two cards with one title. Add " (2)", " (3)" … until the title is free, keeping within the title limit.
 */
export function uniqueQuizTitle(title: string, taken: Iterable<string>, limit = 70): string {
  const key = (value: string) => value.trim().toLocaleLowerCase();
  const used = new Set([...taken].map(key));
  if (!used.has(key(title))) return title;
  for (let n = 2; ; n += 1) {
    const tail = ` (${n})`;
    const chars = [...title.trim()];
    const head = chars.length + tail.length > limit ? chars.slice(0, limit - tail.length).join('').trimEnd() : chars.join('');
    const candidate = `${head}${tail}`;
    if (!used.has(key(candidate))) return candidate;
  }
}
