import { useEffect, useRef, type ChangeEvent } from 'react';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { CUSTOM_QUIZZES_KEY, demoQuiz, pruneTranslations, remapTranslationIds, toQuizPackage, validateQuiz, collectQuizIssues, resolvePendingUploads, uploadedMediaIdsOf, type PendingMediaUpload, type Quiz, type StoredQuizEntry } from '../domain';
import { deleteUploadedMedia, getUploadedMedia, MediaError, saveUploadedMedia } from '../media';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { clearEditorDraft } from '../editor/draftStorage';
import { formatImportedQuizzes, formatMediaFilesAdded, type TranslationKey } from '../i18n';
import type { AppState } from './useAppState';
import { collectUnusedImages, externalizeImages, getImages, imageStoreUsable, isImageDataUrl, markImageStoreUnusable, pendingRefs, putImages } from './imageStore';
import { findArchiveEntry, findQuizPath, looksLikeZip, parseJsonText, withoutForeignUploads } from './importedQuiz';
import { docsUrl } from '../ai/quizFormat';
import { extractQuizJson } from '../ai/extractQuizJson';
import { clampQuizText, normalizeAiQuiz } from '../ai/normalizeAiQuiz';
import { fixRequestText, quizProblems, type QuizProblem } from '../ai/quizIssues';

export type PasteImportResult =
  | { ok: true; title: string; count: number }
  | { ok: false; kind: 'empty' | 'noJson' | 'syntax' | 'truncated' | 'invalid' | 'storage'; detail?: string; problems: QuizProblem[]; fixRequest: string };

class ImportError extends Error {
  constructor(readonly key: TranslationKey) {
    super(key);
  }
}

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

function mediaErrorMessage(error: unknown, t: Translate): string {
  return error instanceof MediaError ? t(`mediaErr_${error.code}` as TranslationKey) : t('cannotSaveMedia');
}

/** ASCII file name stem for a quiz title; Polish letters are transliterated instead of dropped. */
export function exportFileStem(title: string): string {
  const stem = title
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || 'tapquiz';
}

/** Title for a duplicate: always ends with the suffix, trimming the original (by whole characters) to fit the 70-character limit. */
export function duplicateTitle(title: string, suffix: string, limit = 70): string {
  const tail = ` (${suffix})`;
  const room = Math.max(0, limit - [...tail].length);
  const chars = [...title];
  const head = chars.length > room ? `${chars.slice(0, Math.max(0, room - 1)).join('').trimEnd()}…` : title;
  return `${head}${tail}`;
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

export function useQuizLibrary(state: AppState) {
  const { screen, setScreen, locale, customQuizzes, setCustomQuizzes, selectedQuizId, setSelectedQuizId, editingQuiz, setEditingQuiz, setEditorError, setEditorIssues, editorBaseline, setEditorBaseline, setConfirmDiscard, setNotice, hostRef, savedHostSession, t, editingQuizIcon, editingQuizColor } = state;
  /** Uploads stored during the current editor session, so a discarded session can drop them again. */
  const sessionUploadsRef = useRef<Set<string>>(new Set());

  const latestLibraryRef = useRef<Quiz[]>(customQuizzes);

  /** Serialises the library into localStorage. Pictures go to `images` (for IndexedDB) when `useStore` is on, else stay inline. */
  const writeLibrary = (quizzes: Quiz[], useStore: boolean): Map<string, string> | null => {
    const now = Date.now();
    const images = new Map<string, string>();
    const entries: StoredQuizEntry[] = quizzes.map((quiz) => {
      const packaged = toQuizPackage(quiz);
      return {
        storageId: quiz.id,
        createdAt: quiz.createdAt ?? now,
        updatedAt: quiz.updatedAt ?? now,
        ...(quiz.demoKey ? { demoKey: quiz.demoKey } : {}),
        ...(quiz.pendingMediaUploads?.length ? { pendingMediaUploads: quiz.pendingMediaUploads } : {}),
        quiz: { ...packaged, questions: externalizeImages(quiz.id, packaged.questions, images, useStore) },
      };
    });
    try {
      localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(entries));
    } catch (error) {
      console.warn('Could not store the quiz library.', error);
      return null;
    }
    return images;
  };

  /** IndexedDB refused the pictures: keep them inline in localStorage instead, so nothing is lost. */
  const keepImagesInline = () => {
    markImageStoreUnusable();
    if (writeLibrary(latestLibraryRef.current, false)) setNotice(t('imagesKeptInline'), 'warning');
    else setNotice(t('imagesNotSaved'), 'error');
  };

  /** Writes the library; only quizzes listed in `touchedIds` get a new `updatedAt`. Returns false when storage refuses. */
  const persistQuizzes = (quizzes: Quiz[], touchedIds: string[] = []): boolean => {
    const now = Date.now();
    const touched = new Set(touchedIds);
    const updatedQuizzes = quizzes.map((quiz) => ({
      ...quiz,
      createdAt: quiz.createdAt ?? now,
      updatedAt: touched.has(quiz.id) || quiz.updatedAt === undefined ? now : quiz.updatedAt,
    }));
    const useStore = imageStoreUsable();
    const images = writeLibrary(updatedQuizzes, useStore);
    if (!images) return false;
    latestLibraryRef.current = updatedQuizzes;
    setCustomQuizzes(updatedQuizzes);
    if (useStore) {
      void putImages(images).then(() => collectUnusedImages()).catch(() => keepImagesInline());
    }
    return true;
  };

  // Pictures saved by an earlier visit live in IndexedDB: load them into the quizzes, and move pictures
  // that an older version kept inline in localStorage over to IndexedDB.
  const migratedRef = useRef(false);
  useEffect(() => {
    latestLibraryRef.current = customQuizzes;
    if (pendingRefs.size) {
      let cancelled = false;
      void (async () => {
        let found = new Map<string, string>();
        for (let attempt = 0; attempt < 4 && !cancelled; attempt += 1) {
          try { found = await getImages(pendingRefs.values()); } catch { /* IndexedDB unavailable: handled below */ }
          if ([...pendingRefs.values()].every((ref) => found.has(ref))) break;
          // Another tab may still be writing the pictures it just referenced.
          await new Promise((resolve) => window.setTimeout(resolve, 600));
        }
        if (cancelled) return;
        const waiting = new Map(pendingRefs);
        pendingRefs.clear();
        const lost = [...waiting.values()].filter((ref) => !found.has(ref)).length;
        setCustomQuizzes((current) => current.map((quiz) => {
          if (!quiz.questions.some((question) => waiting.has(`${quiz.id}:${question.id}`))) return quiz;
          return {
            ...quiz,
            questions: quiz.questions.map((question) => {
              const ref = waiting.get(`${quiz.id}:${question.id}`);
              const data = ref ? found.get(ref) : undefined;
              return data && !question.imageUrl ? { ...question, imageUrl: data } : question;
            }),
          };
        }));
        if (lost) setNotice(t('imagesMissing', { count: lost }), 'warning');
      })();
      return () => { cancelled = true; };
    }
    if (!migratedRef.current && imageStoreUsable() && customQuizzes.some((quiz) => quiz.questions.some((question) => isImageDataUrl(question.imageUrl)))) {
      migratedRef.current = true;
      persistQuizzes(customQuizzes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customQuizzes]);

  /** Deletes uploads that no saved quiz or active/saved Host session still uses. */
  const releaseMedia = (candidateIds: Iterable<string>, remaining: Quiz[]) => {
    const activeQuiz = hostRef.current?.snapshot.quiz;
    const retained = new Set([...remaining, ...(activeQuiz ? [activeQuiz] : []), ...(savedHostSession ? [savedHostSession.snapshot.quiz] : [])]
      .flatMap((entry) => uploadedMediaIdsOf(entry)));
    const orphaned = [...new Set(candidateIds)].filter((id) => !retained.has(id));
    if (!orphaned.length) return;
    void Promise.all(orphaned.map((id) => deleteUploadedMedia(id)))
      .catch((error: unknown) => setNotice(mediaErrorMessage(error, t), 'error'));
  };

  const removeQuizEntry = (quiz: Quiz) => {
    const demoRestore = quiz.id.startsWith('demo-');
    const remaining = customQuizzes.filter((entry) => entry.id !== quiz.id);
    if (!persistQuizzes(remaining)) { setNotice(t('storageFull'), 'error'); return; }
    clearEditorDraft(quiz.id);
    if (selectedQuizId === quiz.id && !demoRestore) setSelectedQuizId(demoQuiz.id);
    releaseMedia(uploadedMediaIdsOf(quiz), remaining);
    setNotice(t(demoRestore ? 'quizRestoredNotice' : 'quizDeletedNotice'), 'success');
  };

  const duplicateQuiz = (quiz: Quiz) => {
    const idMap = new Map(quiz.questions.map((question) => [question.id, crypto.randomUUID()]));
    const title = duplicateTitle(quiz.title || t('untitledQuiz'), t('duplicateSuffix'));
    const pending = resolvePendingUploads(quiz).map((item) => ({ ...item, questionId: idMap.get(item.questionId) ?? item.questionId }));
    const copy: Quiz = {
      id: crypto.randomUUID(),
      title,
      description: quiz.description,
      icon: quizIconFor(quiz),
      color: quizColorFor(quiz),
      ...(quiz.language ? { language: quiz.language } : {}),
      ...(quiz.translations ? { translations: remapTranslationIds(quiz.translations, idMap) } : {}),
      questions: structuredClone(quiz.questions).map((question) => ({ ...question, id: idMap.get(question.id) ?? crypto.randomUUID() })),
      ...(pending.length ? { pendingMediaUploads: pending } : {}),
    };
    if (!persistQuizzes([...customQuizzes, copy], [copy.id])) { setNotice(t('storageFull'), 'error'); return; }
    setSelectedQuizId(copy.id);
    setNotice(t('quizDuplicatedNotice'), 'success');
  };

  const editorDirty = screen === 'editor' &&
    JSON.stringify({ q: editingQuiz, i: editingQuizIcon, c: editingQuizColor }) !== editorBaseline;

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

  const saveEditedQuiz = (thenSetup = false) => {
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
    const previous = customQuizzes.find((item) => item.id === quiz.id);
    const next = previous
      ? customQuizzes.map((item) => item.id === quiz.id ? quiz : item)
      : [...customQuizzes, quiz];
    if (!persistQuizzes(next, [quiz.id])) { setEditorError(t('storageFull')); return; }
    releaseMedia([...(previous ? uploadedMediaIdsOf(previous) : []), ...sessionUploadsRef.current]
      .filter((id) => !uploadedMediaIdsOf(quiz).includes(id)), next);
    sessionUploadsRef.current.clear();
    clearEditorDraft(quiz.id);
    setSelectedQuizId(quiz.id);
    setConfirmDiscard(false);
    setScreen(thenSetup ? 'setup' : 'library');
    setNotice(t('quizSavedNotice'), 'success');
  };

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
        audioUrl: undefined,
        youtubeVideoId: undefined,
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

  const importQuiz = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const storedIds: string[] = [];
    try {
      let parsed: unknown;
      let archiveFiles: Record<string, Uint8Array> | null = null;
      let archiveQuizPath = '';
      let archiveManifest: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (looksLikeZip(bytes)) {
          archiveFiles = unzipSync(bytes, { filter: (entry) => entry.originalSize <= 16 * 1024 * 1024 });
          const quizPath = findQuizPath(Object.keys(archiveFiles));
          if (!quizPath) throw new ImportError('importErrZipNoQuiz');
          archiveQuizPath = quizPath;
          parsed = parseJsonText(strFromU8(archiveFiles[quizPath]));
          const manifestFile = findArchiveEntry(archiveFiles, quizPath, 'manifest.json');
          if (manifestFile) {
            const manifest: unknown = parseJsonText(strFromU8(manifestFile));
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
      if (!persistQuizzes([...customQuizzes, ...valid], valid.map((quiz) => quiz.id))) throw new Error(t('storageFull'));
      storedIds.length = 0;
      const hasEmbeddedMedia = valid.some((quiz) => quiz.questions.some((question) =>
        question.imageUrl?.startsWith('data:') || question.audioUrl?.startsWith('data:')));
      const large = file.size > 1024 * 1024 || hasEmbeddedMedia;
      const skipped = candidates.length - valid.length;
      setNotice(`${formatImportedQuizzes(valid.length, locale)}${skipped && firstProblem ? ` ${firstProblem}` : ''}${large ? ` ${t('largePackageNotice')}` : ''}`, skipped || large ? 'warning' : 'success');
    } catch (error) {
      releaseMedia(storedIds, customQuizzes);
      setNotice(error instanceof ImportError ? t(error.key)
        : error instanceof MediaError ? mediaErrorMessage(error, t)
          : error instanceof Error ? error.message : t('cannotReadQuiz'), 'error');
    } finally {
      event.target.value = '';
    }
  };

  /** Imports quizzes from text copied out of an AI chat: finds the JSON, tidies it, validates it strictly. */
  const importQuizText = (text: string): PasteImportResult => {
    const base = docsUrl();
    const extracted = extractQuizJson(text);
    if (!extracted.ok) {
      return {
        ok: false, kind: extracted.reason, detail: extracted.detail, problems: [],
        fixRequest: extracted.reason === 'syntax'
          ? fixRequestText([], base, extracted.detail)
          : extracted.reason === 'truncated'
            ? 'Your reply was cut off before the JSON ended. Send the complete quiz again as one JSON object in a single ```json code block, with fewer questions if needed, as described at ' + base + 'format/'
            : 'I could not find a JSON quiz in your reply. Reply with the quiz as one JSON object in a single ```json code block, as described at ' + base + 'format/',
      };
    }
    const normalized = normalizeAiQuiz(extracted.value);
    const candidates = Array.isArray(normalized) ? normalized : [normalized];
    const valid: Quiz[] = [];
    const problems: QuizProblem[] = [];
    candidates.forEach((candidate, index) => {
      const result = validateQuiz(candidate);
      if (result.quiz) { valid.push({ ...result.quiz, id: crypto.randomUUID() }); return; }
      const found = quizProblems(candidate, t);
      problems.push(...(candidates.length > 1 ? found.map((problem) => ({ ...problem, path: `[${index}].${problem.path}` })) : found));
    });
    if (problems.length || !valid.length) {
      const list = problems.length ? problems : [{ path: 'quiz', message: t('importErrNoQuizzes'), raw: 'No quiz found.' }];
      return { ok: false, kind: 'invalid', problems: list, fixRequest: fixRequestText(list, base) };
    }
    if (!persistQuizzes([...customQuizzes, ...valid], valid.map((quiz) => quiz.id))) {
      return { ok: false, kind: 'storage', problems: [], fixRequest: '' };
    }
    setSelectedQuizId(valid[0].id);
    setNotice(formatImportedQuizzes(valid.length, locale), 'success');
    return { ok: true, title: valid[0].title, count: valid.length };
  };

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
    downloadBlob(new Blob([data], { type: 'application/json' }), `${exportFileStem(quiz.title)}.json`);
    if (quiz.questions.some((question) => question.audioSourceType === 'upload')) {
      setNotice(t('exportJsonNoMedia'), 'warning');
    } else if (data.length > 1024 * 1024 || data.includes('data:')) {
      setNotice(t('largeQuizNotice'), 'warning');
    }
  };

  const exportQuizWithMedia = async (quiz: Quiz) => {
    try {
      let missing = 0;
      const media: Array<{ questionIndex: number; fileName: string; path: string; mimeType: string }> = [];
      const files: Record<string, Uint8Array> = {};
      for (let questionIndex = 0; questionIndex < quiz.questions.length; questionIndex += 1) {
        const question = quiz.questions[questionIndex];
        if (question.audioSourceType !== 'upload' || !question.uploadedMediaId) continue;
        const stored = await getUploadedMedia(question.uploadedMediaId);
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
  };

  return { removeQuizEntry, duplicateQuiz, leaveEditor, discardEditor, editQuiz, saveEditedQuiz, editorLiveIssueCount, importQuiz, importQuizText, uploadPendingMediaFiles, uploadQuestionMedia, exportQuiz, exportQuizWithMedia };
}

export type QuizLibraryApi = ReturnType<typeof useQuizLibrary>;
