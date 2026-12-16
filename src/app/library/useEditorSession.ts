import { useEffect, useMemo, useRef, type ChangeEvent } from 'react';
import { collectQuizIssues, pruneTranslations, resolvePendingUploads, uploadedMediaIdsOf, validateQuiz, type Quiz } from '../../domain';
import { saveUploadedMedia } from '../../media/media';
import { clearEditorDraft } from '../../editor/draftStorage';
import { formatMediaFilesAdded } from '../../i18n';
import { quizColorFor, quizIconFor } from '../quizVisuals';
import { libraryIsVolatile } from '../libraryStore';
import type { AppState } from '../useAppState';
import type { LibraryPersistence } from './useLibraryPersistence';
import { mediaErrorMessage } from './quizExport';

export type EditorSessionState = Pick<AppState, 'screen' | 'setScreen' | 'locale' | 'customQuizzes' | 'setSelectedQuizId' | 'editingQuiz' | 'setEditingQuiz' | 'setEditorError' | 'setEditorIssues' | 'editorBaseline' | 'setEditorBaseline' | 'setConfirmDiscard' | 'setNotice' | 't' | 'editingQuizIcon' | 'editingQuizColor'>;

/** One editing session: unsaved-changes tracking, open/leave/discard/save, and the clips uploaded meanwhile. */
export function useEditorSession(state: EditorSessionState, library: Pick<LibraryPersistence, 'enqueue' | 'persistQuizzes' | 'releaseMedia' | 'latestLibraryRef'>) {
  const { screen, setScreen, locale, customQuizzes, setSelectedQuizId, editingQuiz, setEditingQuiz, setEditorError, setEditorIssues, editorBaseline, setEditorBaseline, setConfirmDiscard, setNotice, t, editingQuizIcon, editingQuizColor } = state;
  const { enqueue, persistQuizzes, releaseMedia, latestLibraryRef } = library;
  /** Uploads stored during the current editor session, so a discarded session can drop them again. */
  const sessionUploadsRef = useRef<Set<string>>(new Set());

  // Serializing a quiz with pictures is expensive, so only redo it when the quiz itself changed.
  const editorDirty = useMemo(
    () => screen === 'editor' && JSON.stringify({ q: editingQuiz, i: editingQuizIcon, c: editingQuizColor }) !== editorBaseline,
    [screen, editingQuiz, editingQuizIcon, editingQuizColor, editorBaseline],
  );

  useEffect(() => {
    if (!editorDirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [editorDirty]);

  const closeEditor = () => {
    clearEditorDraft(editingQuiz.id);
    setConfirmDiscard(false);
    sessionUploadsRef.current.clear();
    setScreen('library');
  };
  const leaveEditor = () => {
    if (editorDirty) { setConfirmDiscard(true); return; }
    closeEditor();
  };
  const discardEditor = () => {
    releaseMedia(sessionUploadsRef.current, customQuizzes);
    closeEditor();
  };

  const editQuiz = (quiz: Quiz) => {
    sessionUploadsRef.current.clear();
    setEditingQuiz(structuredClone(quiz));
    setEditorBaseline(JSON.stringify({ q: quiz, i: quizIconFor(quiz), c: quizColorFor(quiz) }));
    setConfirmDiscard(false);
    setEditorError('');
    setEditorIssues([]);
    setScreen('editor');
  };

  const saveEditedQuiz = (thenSetup = false) => enqueue(async () => {
    const draft = pruneTranslations({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor });
    const validation = validateQuiz(draft);
    if (!validation.quiz) {
      const issues = collectQuizIssues(draft);
      setEditorIssues(issues);
      setEditorError(issues.length ? '' : t('invalidQuizDetails'));
      return;
    }
    setEditorIssues([]);
    const { pendingMediaUploads: _stale, ...validated } = validation.quiz;
    const pending = resolvePendingUploads(validation.quiz);
    const quiz: Quiz = { ...validated, ...(pending.length ? { pendingMediaUploads: pending } : {}) };
    const current = latestLibraryRef.current;
    const previous = current.find((item) => item.id === quiz.id);
    const next = previous
      ? current.map((item) => item.id === quiz.id ? quiz : item)
      : [...current, quiz];
    if (!await persistQuizzes(next, [quiz.id])) { setEditorError(t('storageFull')); return; }
    releaseMedia([...(previous ? uploadedMediaIdsOf(previous) : []), ...sessionUploadsRef.current]
      .filter((id) => !uploadedMediaIdsOf(quiz).includes(id)), next);
    sessionUploadsRef.current.clear();
    clearEditorDraft(quiz.id);
    setSelectedQuizId(quiz.id);
    setConfirmDiscard(false);
    setScreen(thenSetup ? 'setup' : 'library');
    if (libraryIsVolatile()) setNotice(t('libraryNotPersisted'), 'warning');
    else setNotice(t('quizSavedNotice'), 'success');
  });

  const editorLiveIssueCount = screen === 'editor'
    ? collectQuizIssues(pruneTranslations({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor })).length
    : 0;

  const attachUpload = (questionId: string, stored: { id: string; fileName: string; mimeType: string }) => {
    sessionUploadsRef.current.add(stored.id);
    setEditingQuiz((current) => ({
      ...current,
      questions: current.questions.map((question) => question.id === questionId ? {
        ...question,
        audioSourceType: 'upload',
        answerFromClipStart: question.audioSourceType ? question.answerFromClipStart : true,
        audioUrl: undefined,
        youtubeVideoId: undefined,
        youtubeMode: undefined,
        uploadedMediaId: stored.id,
        uploadedMediaName: stored.fileName,
        uploadedMediaMimeType: stored.mimeType,
      } : question),
      pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== questionId),
    }));
  };

  const uploadQuestionMedia = async (questionId: string, file: File) => {
    try {
      const stored = await saveUploadedMedia(file);
      attachUpload(questionId, stored);
      setEditorError('');
      setNotice(t('mediaSavedToBrowser', { name: stored.fileName }), 'success');
    } catch (error) {
      setEditorError(mediaErrorMessage(error, t));
    }
  };

  /** Fills the clips a imported quiz still misses, matching file names like `q3-song.mp3` to question 3. */
  const uploadPendingMediaFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const pending = resolvePendingUploads(editingQuiz);
    const assigned = new Set<string>();
    let uploaded = 0;
    try {
      for (const file of files) {
        const namedIndex = /(?:q|question)[-_ ]?(\d+)/i.exec(file.name);
        const target = namedIndex
          ? pending.find((item) => item.questionIndex + 1 === Number(namedIndex[1]) && !assigned.has(item.questionId))
          : files.length === 1 && pending.length === 1 && !assigned.has(pending[0].questionId)
            ? pending[0]
            : undefined;
        if (!target) continue;
        const stored = await saveUploadedMedia(file);
        assigned.add(target.questionId);
        attachUpload(target.questionId, stored);
        uploaded += 1;
      }
      if (uploaded === 0) {
        setEditorError(t('mediaFilenameHint'));
      } else {
        setEditorError('');
        setNotice(formatMediaFilesAdded(uploaded, locale), 'success');
      }
    } catch (error) {
      setEditorError(mediaErrorMessage(error, t));
    } finally {
      event.target.value = '';
    }
  };

  return { editorDirty, leaveEditor, discardEditor, editQuiz, saveEditedQuiz, editorLiveIssueCount, uploadPendingMediaFiles, uploadQuestionMedia };
}
