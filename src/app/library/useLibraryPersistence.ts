import { useEffect, useRef } from 'react';
import { DEFAULT_DEMO_QUIZ, isDemoQuizId, uploadedMediaIdsOf, type Quiz } from '../../domain';
import { localizedDemoQuizzes } from '../../demo/demoQuizzes';
import { deleteUnheldMedia } from '../../media/mediaHold';
import { clearEditorDraft, readEditorDraft } from '../../editor/draftStorage';
import type { AppState } from '../useAppState';
import { libraryIsVolatile, saveLibrary, takeLibraryNotices } from '../libraryStore';
import { uniqueQuizTitle } from '../importedQuiz';
import { buildQuizCopy } from './quizDuplicate';
import { mediaErrorMessage } from './quizExport';

export type LibraryPersistenceState = Pick<AppState, 'locale' | 'customQuizzes' | 'setCustomQuizzes' | 'selectedQuizId' | 'setSelectedQuizId' | 'setNotice' | 'hostRef' | 'savedHostSession' | 't'>;

/** Saving the quiz library: one write at a time, media cleanup, delete and duplicate. */
export function useLibraryPersistence(state: LibraryPersistenceState) {
  const { locale, customQuizzes, setCustomQuizzes, selectedQuizId, setSelectedQuizId, setNotice, hostRef, savedHostSession, t } = state;
  const latestLibraryRef = useRef<Quiz[]>(customQuizzes);

  /** Gives each imported or duplicated quiz a title no card in the library (or earlier in the same batch) already has. */
  const withFreeTitles = (incoming: Quiz[]): Quiz[] => {
    const taken = [...localizedDemoQuizzes(locale).map((quiz) => quiz.title), ...latestLibraryRef.current.map((quiz) => quiz.title)];
    return incoming.map((quiz) => {
      const title = uniqueQuizTitle(quiz.title, taken);
      taken.push(title);
      return title === quiz.title ? quiz : { ...quiz, title };
    });
  };

  /**
   * Library changes run one at a time: each reads the library as the previous one left it, so two quick actions
   * (say, two duplicates) can never overwrite each other while the first is still being written.
   */
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const warnedVolatileRef = useRef(false);
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const result = queueRef.current.then(job, job);
    queueRef.current = result.catch(() => undefined);
    return result;
  };

  /** Writes the library; only quizzes in `touchedIds` get a new `updatedAt`. Resolves false when storage refuses. */
  const persistQuizzes = async (quizzes: Quiz[], touchedIds: string[] = []): Promise<boolean> => {
    const now = Date.now();
    const touched = new Set(touchedIds);
    let fresh = 0;
    const updatedQuizzes = quizzes.map((quiz) => ({
      ...quiz,
      createdAt: quiz.createdAt ?? now + fresh++,
      updatedAt: touched.has(quiz.id) || quiz.updatedAt === undefined ? now : quiz.updatedAt,
    }));
    if (!await saveLibrary(updatedQuizzes, touchedIds)) return false;
    latestLibraryRef.current = updatedQuizzes;
    setCustomQuizzes(updatedQuizzes);
    // One calm warning per visit, shown when it matters (a save), never as a standing banner.
    if (!warnedVolatileRef.current && libraryIsVolatile()) {
      warnedVolatileRef.current = true;
      setNotice(t('libraryNotPersisted'), 'warning');
    }
    return true;
  };

  // Keep the reference current when another tab (or the first load) replaced the library, and report what the first load found.
  useEffect(() => {
    latestLibraryRef.current = customQuizzes;
  }, [customQuizzes]);
  useEffect(() => {
    for (const notice of takeLibraryNotices()) setNotice(t(notice.key, notice.values), notice.tone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Deletes uploads that no saved quiz, active/saved Host session or open editor (in any tab) still uses. */
  const releaseMedia = (candidateIds: Iterable<string>, remaining: Quiz[]) => {
    const activeQuiz = hostRef.current?.snapshot.quiz;
    const retained = new Set([...remaining, ...(activeQuiz ? [activeQuiz] : []), ...(savedHostSession ? [savedHostSession.snapshot.quiz] : [])]
      .flatMap((entry) => uploadedMediaIdsOf(entry)));
    const orphaned = [...new Set(candidateIds)].filter((id) => !retained.has(id));
    if (!orphaned.length) return;
    void Promise.all(orphaned.map((id) => deleteUnheldMedia(id)))
      .catch((error: unknown) => setNotice(mediaErrorMessage(error, t), 'error'));
  };

  const removeQuizEntry = (quiz: Quiz) => enqueue(async () => {
    const demoRestore = isDemoQuizId(quiz.id);
    const remaining = latestLibraryRef.current.filter((entry) => entry.id !== quiz.id);
    if (!await persistQuizzes(remaining)) { setNotice(t('storageFull'), 'error'); return; }
    const draft = readEditorDraft(quiz.id)?.quiz;
    clearEditorDraft(quiz.id);
    if (selectedQuizId === quiz.id && !demoRestore) setSelectedQuizId(DEFAULT_DEMO_QUIZ.id);
    releaseMedia([...uploadedMediaIdsOf(quiz), ...(draft ? uploadedMediaIdsOf(draft) : [])], remaining);
    setNotice(t(demoRestore ? 'quizRestoredNotice' : 'quizDeletedNotice'), 'success');
  });

  const duplicateQuiz = (quiz: Quiz) => enqueue(async () => {
    const [copy] = withFreeTitles([buildQuizCopy(quiz, t)]);
    if (!await persistQuizzes([...latestLibraryRef.current, copy], [copy.id])) { setNotice(t('storageFull'), 'error'); return; }
    setSelectedQuizId(copy.id);
    setNotice(t('quizDuplicatedNotice'), 'success');
  });

  /** Adds imported quizzes under free titles. Resolves false when storage refuses. */
  const addImportedQuizzes = (valid: Quiz[]) => enqueue(async () => {
    const named = withFreeTitles(valid);
    return await persistQuizzes([...latestLibraryRef.current, ...named], named.map((quiz) => quiz.id));
  });

  return { latestLibraryRef, enqueue, persistQuizzes, withFreeTitles, releaseMedia, removeQuizEntry, duplicateQuiz, addImportedQuizzes };
}

export type LibraryPersistence = ReturnType<typeof useLibraryPersistence>;
