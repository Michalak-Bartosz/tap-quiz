import { foldText } from '../../quiz/foldText';
import { toQuizPackage, type Quiz } from '../../domain';
import { getUploadedMedia, MediaError } from '../../media/media';
import type { TranslationKey } from '../../i18n';
import type { ToastTone } from '../../ui/notify';

export type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Notice = (message: string, tone?: ToastTone) => void;

export function mediaErrorMessage(error: unknown, t: Translate): string {
  return error instanceof MediaError ? t(`mediaErr_${error.code}` as TranslationKey) : t('cannotSaveMedia');
}

/** ASCII file name stem for a quiz title; Polish letters are transliterated instead of dropped. */
export function exportFileStem(title: string): string {
  const stem = foldText(title)
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || 'tapquiz';
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.hidden = true;
  // Firefox ignores clicks on detached links, and revoking at once can cancel the download of a big package.
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** The quiz as a portable package: uploaded clips are referenced by name, not by this browser's media id. */
export function portableQuiz(quiz: Quiz) {
  return {
    ...toQuizPackage(quiz),
    questions: quiz.questions.map((question) => {
      if (question.audioSourceType !== 'upload') return question;
      const { uploadedMediaId: _uploadedMediaId, ...portableQuestion } = question;
      return portableQuestion;
    }),
  };
}

/** Downloads the quiz as JSON (clips are not included). */
export function exportQuiz(quiz: Quiz, t: Translate, setNotice: Notice) {
  const data = JSON.stringify(portableQuiz(quiz), null, 2);
  downloadBlob(new Blob([data], { type: 'application/json' }), `${exportFileStem(quiz.title)}.json`);
  if (quiz.questions.some((question) => question.audioSourceType === 'upload')) {
    setNotice(t('exportJsonNoMedia'), 'warning');
  } else if (data.length > 1024 * 1024 || data.includes('data:')) {
    setNotice(t('largeQuizNotice'), 'warning');
  }
}

/** Downloads the quiz as a ZIP with its uploaded clips. */
export async function exportQuizWithMedia(quiz: Quiz, t: Translate, setNotice: Notice) {
  try {
    const { strToU8, zipSync } = await import('fflate');
    let missing = 0;
    const media: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
    const files: Record<string, Uint8Array> = {};
    for (let questionIndex = 0; questionIndex < quiz.questions.length; questionIndex += 1) {
      const question = quiz.questions[questionIndex];
      if (question.audioSourceType !== 'upload') continue;
      // An imported quiz may still be waiting for the file.
      const stored = question.uploadedMediaId ? await getUploadedMedia(question.uploadedMediaId) : undefined;
      if (!stored) { missing += 1; continue; }
      const safeName = stored.fileName.replace(/[\\/:*?"<>|]/g, '-');
      const path = `media/q${questionIndex + 1}-${safeName}`;
      files[path] = new Uint8Array(await stored.blob.arrayBuffer());
      media.push({ questionIndex, fileName: stored.fileName, path, mimeType: stored.mimeType });
    }
    const portable = portableQuiz(quiz);
    files['quiz.json'] = strToU8(JSON.stringify(portable, null, 2));
    files['manifest.json'] = strToU8(JSON.stringify({ version: 1, media }, null, 2));
    const blob = new Blob([zipSync(files)], { type: 'application/zip' });
    downloadBlob(blob, `${exportFileStem(quiz.title)}.zip`);
    if (missing) {
      setNotice(t('exportMissingMedia', { count: missing }), 'warning');
    } else if (blob.size > 1024 * 1024 || portable.questions.some((question) =>
      question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:'))) {
      setNotice(t('packageOverLimitNotice'), 'warning');
    }
  } catch (error) {
    setNotice(error instanceof MediaError ? mediaErrorMessage(error, t) : t('cannotPackageQuiz'), 'error');
  }
}
