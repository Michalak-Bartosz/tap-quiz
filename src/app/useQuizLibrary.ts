import { useCallback, type ChangeEvent, type FormEvent } from 'react';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { CUSTOM_QUIZZES_KEY, demoQuiz, toQuizPackage, validateQuiz, collectQuizIssues, type PendingMediaUpload, type Quiz, type StoredQuizEntry } from '../domain';
import { deleteUploadedMedia, getUploadedMedia, saveUploadedMedia } from '../media';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import type { AppState } from './useAppState';

export function useQuizLibrary(state: AppState) {
  const { screen, setScreen, locale, customQuizzes, setCustomQuizzes, selectedQuizId, setSelectedQuizId, editingQuiz, setEditingQuiz, setEditorError, setEditorIssues, editorBaseline, setEditorBaseline, setConfirmDiscard, setNotice, hostRef, savedHostSession, t, editingQuizIcon, editingQuizColor } = state;
  const persistQuizzes = useCallback((quizzes: Quiz[]) => {
    const now = Date.now();
    const updatedQuizzes = quizzes.map((quiz) => ({
      ...quiz,
      createdAt: quiz.createdAt ?? now,
      updatedAt: now,
    }));
    const entries: StoredQuizEntry[] = updatedQuizzes.map((quiz) => ({
      storageId: quiz.id,
      createdAt: quiz.createdAt ?? now,
      updatedAt: now,
      ...(quiz.demoKey ? { demoKey: quiz.demoKey } : {}),
      ...(quiz.pendingMediaUploads ? { pendingMediaUploads: quiz.pendingMediaUploads } : {}),
      quiz: toQuizPackage(quiz),
    }));
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(entries));
    setCustomQuizzes(updatedQuizzes);
  }, []);

  const removeQuizEntry = (quiz: Quiz) => {
    const remaining = customQuizzes.filter((entry) => entry.id !== quiz.id);
    persistQuizzes(remaining);
    if (selectedQuizId === quiz.id) setSelectedQuizId(demoQuiz.id);
    const activeQuiz = hostRef.current?.snapshot.quiz ?? savedHostSession?.snapshot.quiz;
    const retainedMediaIds = new Set([...remaining, ...(activeQuiz ? [activeQuiz] : [])]
      .flatMap((entry) => entry.questions.flatMap((question) =>
        question.uploadedMediaId ? [question.uploadedMediaId] : [])));
    const orphanedIds = new Set(quiz.questions.flatMap((question) =>
      question.uploadedMediaId && !retainedMediaIds.has(question.uploadedMediaId)
        ? [question.uploadedMediaId]
        : []));
    void Promise.all([...orphanedIds].map((id) => deleteUploadedMedia(id)))
      .catch((error: unknown) => setNotice(error instanceof Error ? error.message : t('cannotSaveMedia')));
  };

  const editorDirty = screen === 'editor' &&
    JSON.stringify({ q: editingQuiz, i: editingQuizIcon, c: editingQuizColor }) !== editorBaseline;
  const leaveEditor = () => {
    if (editorDirty) { setConfirmDiscard(true); return; }
    setScreen('library');
  };

  const editQuiz = (quiz: Quiz) => {
    setEditingQuiz(structuredClone(quiz));
    setEditorBaseline(JSON.stringify({ q: quiz, i: quizIconFor(quiz), c: quizColorFor(quiz) }));
    setConfirmDiscard(false);
    setEditorError('');
    setEditorIssues([]);
    setScreen('editor');
  };

  const saveEditedQuiz = (event: FormEvent, thenSetup = false) => {
    event.preventDefault();
    const validation = validateQuiz({
      ...editingQuiz,
      icon: editingQuizIcon,
      color: editingQuizColor,
    });
    if (!validation.quiz) {
      const issues = collectQuizIssues({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor });
      setEditorIssues(issues);
      setEditorError(issues.length ? '' : validation.error ?? t('invalidQuizDetails'));
      const first = issues.find((issue) => issue.questionIndex !== undefined)?.questionIndex;
      window.setTimeout(() => {
        const target = first !== undefined ? document.querySelectorAll('.question-editor')[first] : document.querySelector('.form-error');
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }
    setEditorIssues([]);
    const quiz = validation.quiz;
    const exists = customQuizzes.some((item) => item.id === quiz.id);
    const next = exists
      ? customQuizzes.map((item) => item.id === quiz.id ? quiz : item)
      : [...customQuizzes, quiz];
    persistQuizzes(next);
    setSelectedQuizId(quiz.id);
    setScreen(thenSetup ? 'setup' : 'library');
    setNotice(t('quizSavedNotice'));
  };

  const editorLiveIssueCount = screen === 'editor'
    ? collectQuizIssues({ ...editingQuiz, icon: editingQuizIcon, color: editingQuizColor }).length
    : 0;

  const importQuiz = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      let parsed: unknown;
      let archiveFiles: Record<string, Uint8Array> | null = null;
      let archiveManifest: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      if (file.name.toLowerCase().endsWith('.zip')) {
        archiveFiles = unzipSync(new Uint8Array(await file.arrayBuffer()));
        const quizPath = archiveFiles['quiz.json']
          ? 'quiz.json'
          : Object.keys(archiveFiles).find((path) => path.toLowerCase().endsWith('.json') &&
            path.toLowerCase() !== 'manifest.json');
        if (!quizPath) throw new Error('The ZIP package does not contain quiz.json.');
        parsed = JSON.parse(strFromU8(archiveFiles[quizPath]));
        if (archiveFiles['manifest.json']) {
          const manifest: unknown = JSON.parse(strFromU8(archiveFiles['manifest.json']));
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
        parsed = JSON.parse(await file.text());
      }
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      const valid: Quiz[] = [];
      const importErrors: string[] = [];
      for (const candidate of candidates) {
        const result = validateQuiz(candidate);
        if (!result.quiz) {
          if (result.error) importErrors.push(result.error);
          continue;
        }
        const questions = [...result.quiz.questions];
        const pendingMediaUploads: PendingMediaUpload[] = [];
        for (let questionIndex = 0; questionIndex < questions.length; questionIndex += 1) {
          const question = questions[questionIndex];
          if (question.audioSourceType !== 'upload') continue;
          const bundledMedia = archiveManifest.find((item) => item.questionIndex === questionIndex);
          const mediaBytes = bundledMedia ? archiveFiles?.[bundledMedia.path] : undefined;
          if (bundledMedia && mediaBytes && archiveFiles) {
            const mediaFile = new File([mediaBytes], bundledMedia.fileName, { type: bundledMedia.mimeType });
            const stored = await saveUploadedMedia(mediaFile);
            questions[questionIndex] = {
              ...question,
              uploadedMediaId: stored.id,
              uploadedMediaName: stored.fileName,
              uploadedMediaMimeType: stored.mimeType,
            };
            continue;
          }
          const existingMedia = question.uploadedMediaId
            ? await getUploadedMedia(question.uploadedMediaId)
            : null;
          if (existingMedia) continue;
          const expectedName = question.uploadedMediaName || `question-${questionIndex + 1}.mp3`;
          questions[questionIndex] = { ...question, uploadedMediaId: undefined };
          pendingMediaUploads.push({ questionId: question.id, questionIndex, expectedName });
        }
        valid.push({
          ...result.quiz,
          id: crypto.randomUUID(),
          questions,
          ...(pendingMediaUploads.length ? { pendingMediaUploads } : {}),
        });
      }
      if (!valid.length) throw new Error(importErrors[0] ?? 'No valid quizzes found in this file.');
      persistQuizzes([...customQuizzes, ...valid]);
      const hasEmbeddedMedia = valid.some((quiz) => quiz.questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:')));
      const large = file.size > 1024 * 1024 || hasEmbeddedMedia;
      setNotice(`${new Intl.NumberFormat(locale).format(valid.length)} ${t('importedQuizzes')}${large ? ` ${t('largePackageNotice')}` : ''}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('cannotReadQuiz'));
    } finally {
      event.target.value = '';
    }
  };

  const uploadPendingMediaFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const pending = editingQuiz.pendingMediaUploads ?? [];
    const assigned = new Set<number>();
    let uploaded = 0;
    try {
      for (const file of files) {
        const namedIndex = /(?:q|question)[-_ ]?(\d+)/i.exec(file.name);
        const target = namedIndex
          ? pending.find((item) => item.questionIndex + 1 === Number(namedIndex[1]) && !assigned.has(item.questionIndex))
          : files.length === 1 && pending.length === 1 && !assigned.has(pending[0].questionIndex)
            ? pending[0]
            : undefined;
        if (!target) continue;
        const stored = await saveUploadedMedia(file);
        assigned.add(target.questionIndex);
        setEditingQuiz((current) => ({
          ...current,
          questions: current.questions.map((question, index) => index === target.questionIndex ? {
            ...question,
            audioSourceType: 'upload',
            audioUrl: undefined,
            youtubeVideoId: undefined,
            uploadedMediaId: stored.id,
            uploadedMediaName: stored.fileName,
            uploadedMediaMimeType: stored.mimeType,
          } : question),
          pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== target.questionId),
        }));
        uploaded += 1;
      }
      if (uploaded === 0) {
        setEditorError(t('mediaFilenameHint'));
      } else {
        setEditorError('');
        setNotice(`${new Intl.NumberFormat(locale).format(uploaded)} ${t('mediaFilesAdded')}`);
      }
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : t('cannotSaveMedia'));
    } finally {
      event.target.value = '';
    }
  };

  const portableQuiz = (quiz: Quiz) => ({
    ...toQuizPackage(quiz),
    questions: quiz.questions.map((question) => {
      if (question.audioSourceType !== 'upload') return question;
      const { uploadedMediaId: _uploadedMediaId, ...portableQuestion } = question;
      return portableQuestion;
    }),
  });

  const exportQuiz = (quiz: Quiz) => {
    const data = JSON.stringify(portableQuiz(quiz), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tapquiz'}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    if (data.length > 1024 * 1024 || data.includes('data:')) {
      setNotice(t('largeQuizNotice'));
    }
  };

  const exportQuizWithMedia = async (quiz: Quiz) => {
    try {
      const media: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      const files: Record<string, Uint8Array> = {};
      for (let questionIndex = 0; questionIndex < quiz.questions.length; questionIndex += 1) {
        const question = quiz.questions[questionIndex];
        if (question.audioSourceType !== 'upload' || !question.uploadedMediaId) continue;
        const stored = await getUploadedMedia(question.uploadedMediaId);
        if (!stored) continue;
        const safeName = stored.fileName.replace(/[\\/:*?"<>|]/g, '-');
        const path = `media/q${questionIndex + 1}-${safeName}`;
        files[path] = new Uint8Array(await stored.blob.arrayBuffer());
        media.push({ questionIndex, fileName: stored.fileName, path, mimeType: stored.mimeType });
      }
      files['quiz.json'] = strToU8(JSON.stringify(portableQuiz(quiz), null, 2));
      files['manifest.json'] = strToU8(JSON.stringify({ version: 1, media }, null, 2));
      const archive = zipSync(files);
      const blob = new Blob([archive], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tapquiz'}.zip`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      if (blob.size > 1024 * 1024 || portableQuiz(quiz).questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:'))) {
        setNotice(t('packageOverLimitNotice'));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('cannotPackageQuiz'));
    }
  };


  return { removeQuizEntry, leaveEditor, editQuiz, saveEditedQuiz, editorLiveIssueCount, importQuiz, uploadPendingMediaFiles, exportQuiz, exportQuizWithMedia };
}

export type QuizLibraryApi = ReturnType<typeof useQuizLibrary>;
