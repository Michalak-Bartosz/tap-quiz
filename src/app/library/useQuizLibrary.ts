import { useRef, type ChangeEvent } from 'react';
import { formatImportedQuizzes, type TranslationKey } from '../../i18n';
import { MediaError } from '../../media/media';
import type { AppState } from '../useAppState';
import { useLibraryPersistence, type LibraryPersistenceState } from './useLibraryPersistence';
import { useEditorSession, type EditorSessionState } from './useEditorSession';
import { exportQuiz, exportQuizWithMedia, mediaErrorMessage } from './quizExport';
import { ImportError, readQuizFile } from './quizImport';

export type QuizLibraryState = LibraryPersistenceState & EditorSessionState & Pick<AppState, 'setSelectedQuizId'>;

/**
 * The library controller the UI uses: persistence (save, delete, duplicate), the editor session, and
 * file import/export. Each concern lives in its own module; this wires them together.
 */
export function useQuizLibrary(state: QuizLibraryState) {
  const { locale, customQuizzes, setSelectedQuizId, setNotice, t } = state;
  const persistence = useLibraryPersistence(state);
  const editor = useEditorSession(state, persistence);
  const screenRef = useRef(state.screen);
  screenRef.current = state.screen;

  const importQuiz = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const storedIds: string[] = [];
    try {
      const { valid, skipped, firstProblem } = await readQuizFile(file, t, storedIds);
      const imported = await persistence.addImportedQuizzes(valid);
      if (!imported) throw new Error(t('storageFull'));
      // A large file is read for a while: a room set up meanwhile keeps the quiz it was opened for.
      if (screenRef.current === 'library') setSelectedQuizId(valid[0].id);
      storedIds.length = 0;
      const hasEmbeddedMedia = valid.some((quiz) => quiz.questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:')));
      const large = file.size > 1024 * 1024 || hasEmbeddedMedia;
      setNotice(`${formatImportedQuizzes(valid.length, locale)}${skipped && firstProblem ? ` ${firstProblem}` : ''}${skipped > 1 && firstProblem ? ` ${t('importSkippedMore', { count: skipped - 1 })}` : ''}${large ? ` ${t('largePackageNotice')}` : ''}`, skipped || large ? 'warning' : 'success');
    } catch (error) {
      persistence.releaseMedia(storedIds, customQuizzes);
      setNotice(error instanceof ImportError ? t(error.key as TranslationKey)
        : error instanceof MediaError ? mediaErrorMessage(error, t)
          : error instanceof Error ? error.message : t('cannotReadQuiz'), 'error');
    } finally {
      event.target.value = '';
    }
  };

  return {
    removeQuizEntry: persistence.removeQuizEntry,
    duplicateQuiz: persistence.duplicateQuiz,
    ...editor,
    importQuiz,
    exportQuiz: (quiz: Parameters<typeof exportQuiz>[0]) => exportQuiz(quiz, t, setNotice),
    exportQuizWithMedia: (quiz: Parameters<typeof exportQuiz>[0]) => exportQuizWithMedia(quiz, t, setNotice),
  };
}
