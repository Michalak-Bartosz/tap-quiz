import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { collectQuizIssues, isDemoQuizId, pruneTranslations, resolvePendingUploads, toQuizPackage, uploadedMediaIdsOf, validateQuiz, type Quiz } from '../../domain';
import { matchPendingFiles } from './pendingMedia';
import { saveUploadedMedia } from '../../media/media';
import { createHold, createMediaHold } from '../../media/mediaHold';
import { clearEditorDraft, EDITING_LOCK } from '../../editor/draftStorage';
import { formatMediaFilesAdded } from '../../i18n';
import { quizColorFor, quizIconFor } from '../quizVisuals';
import { libraryIsVolatile } from '../libraryStore';
import type { AppState } from '../useAppState';
import type { LibraryPersistence } from './useLibraryPersistence';
import { buildQuizCopy } from './quizDuplicate';
import { mediaErrorMessage } from './quizExport';

export type EditorSessionState = Pick<AppState, 'screen' | 'setScreen' | 'locale' | 'setSelectedQuizId' | 'editingQuiz' | 'setEditingQuiz' | 'setEditorError' | 'setEditorIssues' | 'editorBaseline' | 'setEditorBaseline' | 'setConfirmDiscard' | 'setNotice' | 't' | 'editingQuizIcon' | 'editingQuizColor'>;

/** What the open editor has that is not in the quiz yet: a link typed into its field, files and links still being prepared. */
export type EditorPageWork = { handOver: () => void; busy: () => boolean };

/** Takes the author back to the Room the editor was opened from, if one is open, with what was saved. */
export type ReturnToRoom = (saved?: Quiz) => boolean;

/** One editing session: unsaved-changes tracking, open/leave/discard/save, and the clips uploaded meanwhile. */
export function useEditorSession(state: EditorSessionState, library: Pick<LibraryPersistence, 'enqueue' | 'persistQuizzes' | 'withFreeTitles' | 'releaseMedia' | 'latestLibraryRef'>, returnToRoom: ReturnToRoom) {
  const { screen, setScreen, locale, setSelectedQuizId, editingQuiz, setEditingQuiz, setEditorError, setEditorIssues, editorBaseline, setEditorBaseline, setConfirmDiscard, setNotice, t, editingQuizIcon, editingQuizColor } = state;
  const { enqueue, persistQuizzes, withFreeTitles, releaseMedia, latestLibraryRef } = library;
  /**
   * Every upload the current editor session has seen or stored. Other tabs cannot delete them meanwhile, and when the
   * session ends, those nothing saved uses are deleted.
   */
  const [mediaHold] = useState(createMediaHold);
  useEffect(() => {
    if (screen === 'editor') mediaHold.keep(uploadedMediaIdsOf(editingQuiz));
  }, [screen, editingQuiz, mediaHold]);
  useEffect(() => {
    if (screen !== 'editor') return;
    const open = createHold(EDITING_LOCK);
    open.keep([editingQuiz.id]);
    return () => void open.drop();
  }, [screen, editingQuiz.id]);
  /** A save that found a newer version in the library waits here for the author to choose what happens to it. */
  const [saveConflict, setSaveConflict] = useState<{ thenSetup: boolean } | null>(null);
  /** Counts editing sessions, so a file that finishes storing after its session ended is not kept. */
  const sessionRef = useRef(0);
  const endMediaSession = (replaced: string[] = []) => {
    sessionRef.current += 1;
    void mediaHold.drop().then((held) => releaseMedia([...held, ...replaced], latestLibraryRef.current));
  };

  // Serializing a quiz with pictures is expensive, so only redo it when the quiz itself changed.
  const editorDirty = useMemo(
    () => screen === 'editor' && JSON.stringify({ q: editingQuiz, i: editingQuizIcon, c: editingQuizColor }) !== editorBaseline,
    [screen, editingQuiz, editingQuizIcon, editingQuizColor, editorBaseline],
  );

  const pageWorkRef = useRef<EditorPageWork | null>(null);
  const dirtyRef = useRef(editorDirty);
  dirtyRef.current = editorDirty;
  const hasUnsavedWork = () => dirtyRef.current || Boolean(pageWorkRef.current?.busy());

  useEffect(() => {
    if (screen !== 'editor') return;
    const warn = (event: BeforeUnloadEvent) => { if (hasUnsavedWork()) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [screen]);

  const closeEditor = () => {
    // Left before the editor showed (its code still loading, or failed to): a draft it never offered stays.
    if (pageWorkRef.current) clearEditorDraft(editingQuiz.id);
    setConfirmDiscard(false);
    endMediaSession();
    if (!returnToRoom()) setScreen('library');
  };
  /** The author does not want the draft back: what was uploaded only for it goes too. */
  const dropDraft = (draft: Quiz) => {
    clearEditorDraft(draft.id);
    releaseMedia(uploadedMediaIdsOf(draft), latestLibraryRef.current);
  };
  const leaveEditor = () => {
    // Back from the browser or the phone leaves the field focused: its link goes to the question first.
    pageWorkRef.current?.handOver();
    if (hasUnsavedWork()) { setConfirmDiscard(true); return; }
    closeEditor();
  };
  const editQuiz = (quiz: Quiz) => {
    // A session left without closing the editor keeps its draft, so its uploads are only let go, not deleted.
    void mediaHold.drop();
    sessionRef.current += 1;
    setEditingQuiz(structuredClone(quiz));
    setEditorBaseline(JSON.stringify({ q: quiz, i: quizIconFor(quiz), c: quizColorFor(quiz) }));
    setConfirmDiscard(false);
    setSaveConflict(null);
    setEditorError('');
    setEditorIssues([]);
    setScreen('editor');
  };

  /** `choice` answers the question asked when the library holds a newer version of this quiz. */
  const saveEditedQuiz = (thenSetup = false, choice?: 'overwrite' | 'copy') => {
    const session = sessionRef.current;
    return enqueue(async () => {
      // Pressed again while the first save was still being written.
      if (session !== sessionRef.current) return;
      setSaveConflict(null);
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
      // Saved elsewhere since the version that was edited here (a restored draft remembers its own).
      const newer = previous !== undefined && previous.updatedAt !== editingQuiz.updatedAt
        && JSON.stringify(toQuizPackage(previous)) !== JSON.stringify(toQuizPackage(quiz));
      // Nothing was changed here, so there is nothing to put over the newer version.
      const keepNewer = newer && !editorDirty;
      // A demo saved as it was stays the built-in one: a copy would stop following the app's language.
      const untouchedDemo = !previous && !editorDirty && isDemoQuizId(quiz.id);
      if (newer && !keepNewer && !choice) { setSaveConflict({ thenSetup }); return; }
      const saved = keepNewer ? previous : choice === 'copy' && newer ? withFreeTitles([buildQuizCopy(quiz, t)])[0] : quiz;
      if (!keepNewer && !untouchedDemo) {
        const next = previous && saved.id === previous.id
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved];
        if (!await persistQuizzes(next, [saved.id])) { setEditorError(t('storageFull')); return; }
      }
      // What the library held under this id may differ from what was opened here (another tab saved it meanwhile).
      endMediaSession(previous ? uploadedMediaIdsOf(previous) : []);
      clearEditorDraft(quiz.id);
      setSelectedQuizId(saved.id);
      setConfirmDiscard(false);
      if (!returnToRoom(saved)) setScreen(thenSetup ? 'setup' : 'library');
      if (libraryIsVolatile()) setNotice(t('libraryNotPersisted'), 'warning');
      else if (!keepNewer) setNotice(t('quizSavedNotice'), 'success');
    });
  };

  const editorLiveIssueCount = screen === 'editor'
    ? collectQuizIssues(pruneTranslations({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor })).length
    : 0;

  /** `newClip`: another recording, so the fragment marked in the old one is dropped. */
  const attachUpload = (questionId: string, stored: { id: string; fileName: string; mimeType: string }, { newClip = false, onlyMissing = false } = {}) => {
    mediaHold.keep([stored.id]);
    setEditingQuiz((current) => ({
      ...current,
      questions: current.questions.map((question) => question.id === questionId
        // A missing file that was replaced by hand while this one was being stored stays replaced.
        && (!onlyMissing || (question.audioSourceType === 'upload' && !question.uploadedMediaId)) ? {
        ...question,
        ...(newClip ? { audioStartSec: 0, audioEndSec: undefined, audioDurationSec: undefined } : {}),
        audioSourceType: 'upload',
        answerFromClipStart: question.audioSourceType ? question.answerFromClipStart : true,
        audioUrl: undefined,
        youtubeVideoId: undefined,
        youtubeMode: undefined,
        autoCinema: undefined,
        uploadedMediaId: stored.id,
        uploadedMediaName: stored.fileName,
        uploadedMediaMimeType: stored.mimeType,
      } : question),
      pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== questionId),
    }));
  };

  /** Stores a file for the open editor; `null` when the editor was left meanwhile, and the copy is deleted again. */
  const storeForSession = async (file: File) => {
    const session = sessionRef.current;
    const stored = await saveUploadedMedia(file);
    if (session === sessionRef.current) return stored;
    releaseMedia([stored.id], latestLibraryRef.current);
    return null;
  };

  /** `quiet`: the caller announces the new clip itself. `wanted`: asked once the file is stored. Returns whether the file was kept. */
  const uploadQuestionMedia = async (questionId: string, file: File, { newClip = false, quiet = false, wanted = (_storedId: string): boolean => true } = {}) => {
    try {
      const stored = await storeForSession(file);
      if (!stored) return false;
      if (!wanted(stored.id)) { releaseMedia([stored.id], latestLibraryRef.current); return false; }
      attachUpload(questionId, stored, { newClip });
      setEditorError('');
      if (!quiet) setNotice(t('mediaSavedToBrowser', { name: stored.fileName }), 'success');
      return true;
    } catch (error) {
      setEditorError(mediaErrorMessage(error, t));
      return false;
    }
  };

  /** Fills the clips an imported quiz still misses from the files picked together. */
  const uploadPendingMediaFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const { matches, unused } = matchPendingFiles(Array.from(event.target.files ?? []), resolvePendingUploads(editingQuiz));
    const names = unused.join(', ');
    let uploaded = 0;
    try {
      for (const [file, questionIds] of matches) {
        const stored = await storeForSession(file);
        if (!stored) return;
        for (const questionId of questionIds) attachUpload(questionId, stored, { onlyMissing: true });
        uploaded += 1;
      }
      if (uploaded === 0) {
        setEditorError(t('mediaFilenameHint', { names }));
      } else {
        const added = formatMediaFilesAdded(uploaded, locale);
        setEditorError('');
        setNotice(unused.length ? `${added} ${t('mediaFilesUnused', { names })}` : added, unused.length ? 'warning' : 'success');
      }
    } catch (error) {
      setEditorError(mediaErrorMessage(error, t));
    } finally {
      event.target.value = '';
    }
  };

  return { editorDirty, pageWorkRef, saveConflict, dismissSaveConflict: () => setSaveConflict(null), leaveEditor, discardEditor: closeEditor, dropDraft, editQuiz, saveEditedQuiz, editorLiveIssueCount, uploadPendingMediaFiles, uploadQuestionMedia };
}
