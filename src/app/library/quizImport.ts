import { collectQuizIssues, validateQuiz, type PendingMediaUpload, type Quiz } from '../../domain';
import { MediaError, saveUploadedMedia } from '../../media/media';
import type { TranslationKey } from '../../i18n';
import { clampQuizText } from '../../ai/normalizeAiQuiz';
import { findArchiveEntry, findQuizPath, looksLikeZip, parseJsonText, withoutForeignUploads } from '../importedQuiz';
import type { Translate } from './quizExport';

const MAX_IMPORT_BYTES = 200 * 1024 * 1024;

/** A problem with the file as a whole; the message is a translation key. */
export class ImportError extends Error {
  constructor(readonly key: TranslationKey) {
    super(key);
  }
}

export interface QuizFileImport {
  /** Quizzes that passed validation, with fresh ids; titles are not yet made unique. */
  valid: Quiz[];
  /** How many entries of the file were not quizzes or were invalid. */
  skipped: number;
  /** The first reason an entry was skipped (already translated), empty when none was. */
  firstProblem: string;
}

/**
 * Reads a quiz file (JSON, a list of quizzes, or a ZIP package with its clips) into validated quizzes.
 * Clips bundled in a ZIP are stored in the browser; their ids are pushed to `storedIds` as soon as they exist,
 * so the caller can release them when the import is abandoned. Throws a readable error when nothing can be imported.
 */
export async function readQuizFile(file: File, t: Translate, storedIds: string[]): Promise<QuizFileImport> {
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError('importErrTooLarge');
  const { strFromU8, unzipSync } = await import('fflate');
  let parsed: unknown;
  let archiveFiles: Record<string, Uint8Array> | null = null;
  let archiveQuizPath = '';
  let archiveManifest: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (looksLikeZip(bytes)) {
      // Skip oversized clips, and stop unpacking once the declared total is past the limit (a bomb of many big entries).
      // The quiz itself carries its pictures inside, so a quiz with many of them is far bigger than any one clip.
      let unpacked = 0;
      archiveFiles = unzipSync(bytes, { filter: (entry) => (/\.json$/i.test(entry.name) || entry.originalSize <= 16 * 1024 * 1024) && (unpacked += entry.originalSize) <= MAX_IMPORT_BYTES });
      const quizPath = findQuizPath(Object.keys(archiveFiles));
      if (!quizPath) throw new ImportError('importErrZipNoQuiz');
      archiveQuizPath = quizPath;
      parsed = parseJsonText(strFromU8(archiveFiles[quizPath]));
      const manifestFile = findArchiveEntry(archiveFiles, quizPath, 'manifest.json');
      if (manifestFile) {
        let manifest: unknown;
        // A broken list of clips costs only the clips (they are asked for again), not a quiz that reads fine.
        try { manifest = parseJsonText(strFromU8(manifestFile)); } catch { manifest = undefined; }
        if (manifest && typeof manifest === 'object' && 'media' in manifest && Array.isArray(manifest.media)) {
          archiveManifest = manifest.media.flatMap((item): Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> => {
            if (!item || typeof item !== 'object' || !('questionIndex' in item) ||
              !Number.isInteger(item.questionIndex) || !('fileName' in item) || typeof item.fileName !== 'string' ||
              !('path' in item) || typeof item.path !== 'string' || !('mimeType' in item) || typeof item.mimeType !== 'string') {
              return [];
            }
            return [{ questionIndex: Number(item.questionIndex), fileName: item.fileName, path: item.path, mimeType: item.mimeType }];
          });
        }
      }
    } else {
      parsed = parseJsonText(new TextDecoder().decode(bytes));
    }
  } catch (error) {
    throw error instanceof ImportError ? error : new ImportError('importErrInvalidFile');
  }
  const candidates = Array.isArray(parsed) ? parsed : [parsed];
  if (!candidates.length) throw new Error(t('importErrNoQuizzes'));
  const valid: Quiz[] = [];
  let firstProblem = '';
  let noQuizEntry = false;
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      // null, a number, a string or a nested list is not a quiz at all; "invalid question value" would mislead.
      // A real problem in another quiz of the same file is more useful to report than this one.
      noQuizEntry = true;
      continue;
    }
    const result = validateQuiz(clampQuizText(candidate));
    if (!result.quiz) {
      if (!firstProblem) {
        const issue = collectQuizIssues(candidate)[0];
        const name = candidate && typeof candidate === 'object' && 'title' in candidate && typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title.trim()
          : t('importedFileUntitled');
        const message = issue ? t(`issue_${issue.code}` as TranslationKey) : result.error ?? t('cannotReadQuiz');
        firstProblem = t('importErrQuiz', {
          name,
          problem: issue?.questionIndex !== undefined
            ? t('importErrQuestion', { number: issue.questionIndex + 1, problem: message })
            : message,
        });
      }
      continue;
    }
    const cleaned = withoutForeignUploads(result.quiz);
    const questions = [...cleaned.questions];
    const pendingMediaUploads: PendingMediaUpload[] = [];
    for (let questionIndex = 0; questionIndex < questions.length; questionIndex += 1) {
      const question = questions[questionIndex];
      if (question.audioSourceType !== 'upload') continue;
      const bundledMedia = archiveManifest.find((item) => item.questionIndex === questionIndex);
      const mediaBytes = bundledMedia && archiveFiles ? findArchiveEntry(archiveFiles, archiveQuizPath, bundledMedia.path) : undefined;
      if (bundledMedia && mediaBytes && archiveFiles) {
        const mediaFile = new File([new Uint8Array(mediaBytes)], bundledMedia.fileName, { type: bundledMedia.mimeType });
        try {
          const stored = await saveUploadedMedia(mediaFile);
          storedIds.push(stored.id);
          questions[questionIndex] = {
            ...question,
            uploadedMediaId: stored.id,
            uploadedMediaName: stored.fileName,
            uploadedMediaMimeType: stored.mimeType,
          };
          continue;
        } catch (error) {
          // A broken bundled file only costs that one clip; it falls back to a pending upload.
          if (!(error instanceof MediaError) || error.code === 'storage' || error.code === 'unsupported' || error.code === 'blocked' || error.code === 'open') throw error;
        }
      }
      const expectedName = question.uploadedMediaName || `question-${questionIndex + 1}.mp3`;
      questions[questionIndex] = { ...question, uploadedMediaId: undefined };
      pendingMediaUploads.push({ questionId: question.id, questionIndex, expectedName });
    }
    valid.push({
      ...cleaned,
      id: crypto.randomUUID(),
      questions,
      ...(pendingMediaUploads.length ? { pendingMediaUploads } : {}),
    });
  }
  if (!firstProblem && noQuizEntry) firstProblem = t('importErrNoQuizzes');
  if (!valid.length) throw new Error(firstProblem || t('importErrNoQuizzes'));
  return { valid, skipped: candidates.length - valid.length, firstProblem };
}
