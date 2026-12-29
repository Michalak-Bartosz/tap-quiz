import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { questionKindOf, baseLanguageOf, type Quiz, collectQuizIssues, emptyTranslation, localizeQuiz, pruneTranslations, quizLanguages, resolvePendingUploads, type QuestionKind, type QuizLanguage, type QuizTranslation } from '../domain';
import { formatQuestionCount, type TranslationKey } from '../i18n';
import type { AppModel } from '../app/useAppModel';
import { quizColorFor, quizIconFor } from '../app/quizVisuals';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { ConfirmDialog, useErrorToast, useNotify } from '../ui/notify';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { useEditorText } from '../editor/editorText';
import { useEditHistory } from '../editor/useEditHistory';
import { useFooterOffset } from '../editor/useFooterOffset';
import { clearEditorDraft, readEditorDraft, writeEditorDraft } from '../editor/draftStorage';
import { AiSheet, type AiDraft, type AiTab } from '../editor/ai/AiSheet';
import { ShortcutsDialog } from '../editor/ShortcutsDialog';
import { appendGenerated, isBlankQuiz, replaceWithGenerated } from '../editor/ai/applyGenerated';
import type { PromptScope } from '../editor/ai/PasteStep';
import { QuestionSidebar } from '../editor/QuestionSidebar';
import { QuestionForm } from '../editor/QuestionForm';
import { QuestionHeader } from '../editor/QuestionHeader';
import { useMediaDrop } from '../editor/useMediaDrop';
import { useQuestionMedia } from '../editor/useQuestionMedia';
import { QuestionPreview } from '../editor/QuestionPreview';
import { DetailsForm } from '../editor/DetailsForm';
import { LanguageBar } from '../editor/LanguageBar';
import { TranslationForm } from '../editor/TranslationForm';
import { useTranslationText } from '../editor/translationText';
import { translationsAfterEdit, type OptionTranslationMemory } from '../editor/translationMemory';
import { issueCodesOf } from '../quiz/issueSections';
import { RequiredMark } from '../ui/RequiredMark';
import { IssueSummary } from '../editor/IssueSummary';
import { TemplateStrip } from '../editor/TemplateStrip';
import { instantiateTemplate, templateLabel, type QuizTemplate } from '../templates/quizTemplates';
import { useAfterPress } from '../editor/useAfterPress';
import { createQuestion, duplicateQuestion, withCopyAfter, moveInList, totalSeconds, touchedIssueCodes, type NewQuestionPreset, TRUE_FALSE_LABELS, withBaseLanguage } from '../editor/questionOps';

type Pane = 'list' | 'edit' | 'preview';
const KIND_LABEL: Record<QuestionKind, TranslationKey> = { CHOICE: 'kindChoice', MULTI: 'kindMulti', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' };

export function EditorScreen({ app }: { app: AppModel }) {
  const { confirmDiscard, hostRuntime, discardEditor, dismissSaveConflict, dropDraft, saveConflict, editorDirty: dirty, editingQuiz: quiz, editingQuizColor: color, editingQuizIcon: icon, editorBaseline, editorAi, editorError, editorIssues, leaveEditor, locale, pageWorkRef, saveEditedQuiz, setConfirmDiscard, setEditingQuiz, setEditorAi, t, uploadPendingMediaFiles, uploadQuestionMedia } = app;
  const tx = useEditorText(locale);
  const tl = useTranslationText(locale);
  const [languageChoice, setLanguageChoice] = useState<QuizLanguage | null>(null);
  const history = useEditHistory(quiz, setEditingQuiz);
  const [selected, setSelected] = useState<string>(quiz.questions[0]?.id ?? 'details');
  const [pane, setPane] = useState<Pane>('edit');
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const notify = useNotify();
  const [showShortcuts, setShowShortcuts] = useState(false);
  // The AI helper opens straight away when the editor was started from "Generate with AI" in the library.
  const [aiOpen, setAiOpen] = useState<AiTab | null>(editorAi);
  const [aiDraft, setAiDraft] = useState<AiDraft>({ pasted: '', prompt: null });
  const [draftAt, setDraftAt] = useState<number | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  useFooterOffset(footerRef);
  const focusPrompt = useRef(false);
  const translationMemory = useRef<OptionTranslationMemory>(new Map());
  const lastIndex = useRef(0);

  const draftQuiz = useMemo(() => pruneTranslations({ ...quiz, icon, color }), [quiz, icon, color]);
  const baseLanguage = baseLanguageOf(quiz);
  const activeLanguage = languageChoice && quizLanguages(quiz).includes(languageChoice) ? languageChoice : baseLanguage;
  const translating = activeLanguage !== baseLanguage;
  const liveIssues = useMemo(() => collectQuizIssues(draftQuiz), [draftQuiz]);
  const submitted = editorIssues.length > 0;
  const pendingUploads = resolvePendingUploads(quiz);
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), [locale]);

  const [draftOffer, setDraftOffer] = useState(() => {
    const found = readEditorDraft(quiz.id);
    if (!found) return null;
    const asBaseline = JSON.stringify({ q: found.quiz, i: quizIconFor(found.quiz), c: quizColorFor(found.quiz) });
    return asBaseline === editorBaseline ? null : found;
  });

  const selectedIndex = quiz.questions.findIndex((question) => question.id === selected);
  const current = quiz.questions[selectedIndex];
  if (selectedIndex >= 0) lastIndex.current = selectedIndex;
  useEffect(() => {
    if (selected !== 'details' && selectedIndex < 0) setSelected(quiz.questions[Math.min(lastIndex.current, quiz.questions.length - 1)]?.id ?? 'details');
  }, [selected, selectedIndex, quiz.questions]);

  // Issues are shown for questions the author touched, and for all of them after a failed save.
  const issuesById = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const issue of liveIssues) {
      const id = issue.questionIndex !== undefined ? quiz.questions[issue.questionIndex]?.id : undefined;
      if (!id) continue;
      if (!map.has(id)) map.set(id, new Set());
      map.get(id)?.add(issue.code);
    }
    return map;
  }, [liveIssues, quiz.questions]);
  const shownCodes = (id: string): ReadonlySet<string> =>
    new Set([...issuesById.get(id) ?? []].filter((code) => submitted || touched.has(`${id}:${code}`)));
  const invalidIds = useMemo(() => new Set(quiz.questions.filter((question) => {
    const codes = issuesById.get(question.id);
    return codes !== undefined && [...codes].some((code) => submitted || touched.has(`${question.id}:${code}`));
  }).map((question) => question.id)), [quiz.questions, issuesById, submitted, touched]);
  const [titleTouched, setTitleTouched] = useState(false);
  /** The question added as a picture or a clip question: its media cards start open. */
  const [mediaQuestion, setMediaQuestion] = useState('');
  const afterPress = useAfterPress();
  const titleIssue = liveIssues.some((issue) => issue.code === 'title') && (submitted || titleTouched);

  const touch = (id: string, codes: string[]) => setTouched((previous) => {
    const next = new Set(previous);
    for (const code of codes) next.add(`${id}:${code}`);
    return next;
  });

  const untouch = (id: string, codes: string[]) => setTouched((previous) => {
    const next = new Set(previous);
    for (const code of codes) next.delete(`${id}:${code}`);
    return next;
  });

  // After a failed save, jump to the first problem. It is in the base text, whichever language is open.
  useEffect(() => {
    if (!editorIssues.length) return;
    setLanguageChoice(null);
    const first = editorIssues.find((issue) => issue.questionIndex !== undefined);
    if (first?.questionIndex !== undefined) {
      const id = quiz.questions[first.questionIndex]?.id;
      if (id) { setSelected(id); setPane('edit'); }
    // The title is a field again only once the base language is back on screen.
    } else window.setTimeout(() => titleRef.current?.focus());
    // Runs once per failed save attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorIssues]);

  useEffect(() => {
    if (focusPrompt.current && current) { focusPrompt.current = false; promptRef.current?.focus(); }
  }, [selected, current]);

  // Autosave a draft so a crash or accidental reload never loses work.
  useEffect(() => {
    if (draftOffer) return;
    if (!dirty) { clearEditorDraft(quiz.id); setDraftAt(null); return; }
    const timer = window.setTimeout(() => { setDraftAt(writeEditorDraft(draftQuiz) ? Date.now() : null); }, 800);
    return () => window.clearTimeout(timer);
  }, [dirty, draftQuiz, draftOffer, quiz.id]);

  // "Undo" in a toast takes back the last change, so it goes away once there is a newer one or the editor is closed:
  // the next quiz would otherwise get the content of this one.
  const undoOffered = useRef(false);
  const offerUndo = (message: string, tone?: 'success') => {
    undoOffered.current = true;
    notify.show({ id: 'editor-undo', message, tone, action: { label: tx('undo'), onClick: () => history.undo() } });
  };
  useEffect(() => {
    if (undoOffered.current) undoOffered.current = false;
    else notify.dismiss('editor-undo');
  }, [quiz, notify]);
  const allFixed = liveIssues.length === 0;
  useEffect(() => { if (allFixed) notify.dismiss('editor-issues'); }, [allFixed, notify]);
  useEffect(() => () => { notify.dismiss('editor-undo'); notify.dismiss('editor-issues'); }, [notify]);

  // Save failures and validation problems are shown as toasts so they are seen even when the form is scrolled.
  useErrorToast('editor-error', editorError);
  useEffect(() => {
    if (editorIssues.length) notify.show({ id: 'editor-issues', message: tx('statusIssues', { count: editorIssues.length }), tone: 'error' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorIssues, notify]);

  const media = useQuestionMedia({
    paused: Boolean(draftOffer),
    latestQuiz: () => latest.current.quiz,
    setQuiz: setEditingQuiz,
    breakHistoryGroup: history.breakGroup,
    offerUndo,
    uploadClip: uploadQuestionMedia,
    t,
    tx,
  });
  /** The question a drop or a paste goes to: the open one, in the base language. */
  const intakeQuestion = !translating && selected !== 'details' && !draftOffer ? current : undefined;
  const draggingMedia = useMediaDrop((result) => {
    if (!intakeQuestion) { notify.show({ id: 'media-intake', message: tx('intakeNoQuestion'), tone: 'error' }); return; }
    setPane('edit');
    void media.add(intakeQuestion.id, result);
  });

  /** A link typed into its field has not reached the question (or been copied into it) yet: leaving the field does that. */
  const handOverTypedLink = () => {
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.closest('.quick-link, .image-url')) field.blur();
  };
  // A reply pasted into the assistant and not used yet is lost with the editor.
  const unusedReply = aiDraft.pasted.trim() !== '';
  useEffect(() => {
    pageWorkRef.current = { handOver: () => flushSync(handOverTypedLink), busy: () => unusedReply || media.busy() };
    return () => { pageWorkRef.current = null; };
  });
  // Saved from an effect, so that what arrived meanwhile is in the quiz the save reads.
  const [saveRequest, setSaveRequest] = useState<{ thenSetup: boolean } | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const save = async (thenSetup: boolean) => {
    if (saving.current) return;
    saving.current = true;
    handOverTypedLink();
    await media.settled();
    saving.current = false;
    if (mounted.current) setSaveRequest({ thenSetup });
  };
  useEffect(() => {
    if (saveRequest) saveEditedQuiz(saveRequest.thenSetup);
    // Once per request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveRequest]);

  const setTranslation = (language: QuizLanguage, translation: QuizTranslation) =>
    setEditingQuiz((c) => ({ ...c, translations: { ...c.translations, [language]: translation } }));
  const addTranslation = (language: QuizLanguage) => {
    history.breakGroup();
    setEditingQuiz((c) => ({ ...c, translations: { ...c.translations, [language]: emptyTranslation(c) } }));
    setLanguageChoice(language);
    notify.show({ message: tl('translationAdded'), tone: 'success' });
  };
  const removeTranslation = (language: QuizLanguage) => {
    history.breakGroup();
    setEditingQuiz((c) => {
      const { [language]: _gone, ...rest } = c.translations ?? {};
      const { translations: _old, ...others } = c;
      return Object.keys(rest).length ? { ...others, translations: rest } : others;
    });
    setLanguageChoice(null);
    offerUndo(tl('translationRemoved'));
  };
  /** The last change of the base language: taken straight back, the quiz is as it was, its blank translated fields too. */
  const lastSwap = useRef<{ before: Quiz; after: Quiz } | null>(null);
  const changeBaseLanguage = (language: QuizLanguage) => {
    const last = lastSwap.current;
    const next = last && last.after === quiz && baseLanguageOf(last.before) === language ? last.before : withBaseLanguage(quiz, language);
    lastSwap.current = { before: quiz, after: next };
    history.breakGroup();
    // The page stays on the base text: the tab picked earlier may name a translation now.
    setLanguageChoice(null);
    setEditingQuiz(next);
  };
  useEffect(() => { if (editorAi) setEditorAi(null); }, [editorAi, setEditorAi]);
  const applyGenerated = (scope: PromptScope, [first, ...rest]: Quiz[]) => {
    history.breakGroup();
    const replacing = scope === 'quiz';
    // A reply with several quizzes becomes one: the questions of the others are added after the first.
    const next = rest.reduce(appendGenerated, replacing ? replaceWithGenerated(quiz, first) : appendGenerated(quiz, first));
    const count = [first, ...rest].reduce((sum, entry) => sum + entry.questions.length, 0);
    setEditingQuiz(next);
    setLanguageChoice(null);
    setSelected(next.questions[replacing ? 0 : next.questions.length - count]?.id ?? 'details');
    setAiDraft((current) => ({ ...current, pasted: '' }));
    setAiOpen(null);
    setPane('edit');
    offerUndo(tx(replacing ? 'aiApplied' : 'aiAdded', { count }), 'success');
  };
  const applyTemplate = (template: QuizTemplate) => {
    history.breakGroup();
    // Like a reply of the assistant: the entry in the library stays the same one, saved over the version that was opened.
    const next = replaceWithGenerated(quiz, instantiateTemplate(template, quiz.id, locale));
    setEditingQuiz(next);
    setLanguageChoice(null);
    setSelected(next.questions[0]?.id ?? 'details');
    setPane('edit');
    offerUndo(tx('templateApplied', { name: templateLabel(template, locale).title }), 'success');
  };
  const labels = TRUE_FALSE_LABELS[baseLanguage];
  const goToIssue = (questionIndex: number | undefined) => {
    const id = questionIndex !== undefined ? quiz.questions[questionIndex]?.id : undefined;
    // Rendered at once: the field to focus may only appear with it, and nothing may wait to steal the focus later.
    flushSync(() => { setLanguageChoice(null); if (id) select(id); });
    (id ? promptRef : titleRef).current?.focus();
  };
  const select = (id: string) => { setSelected(id); setPane('edit'); };
  const step = (by: -1 | 1) => {
    const next = quiz.questions[selectedIndex + by];
    if (!next) return;
    handOverTypedLink();
    select(next.id);
  };
  const patchQuestion = (id: string, next: typeof quiz.questions[number], optionOrder?: number[]) => {
    const before = quiz.questions.find((question) => question.id === id);
    // Outside the state update: it fills the memory, and React may run an updater twice.
    const translations = translationsAfterEdit(quiz.translations, before, next, optionOrder, translationMemory.current);
    setEditingQuiz((c) => ({
      ...c,
      questions: c.questions.map((question) => question.id === id ? next : question),
      ...(translations ? { translations } : {}),
    }));
    if (!before) return;
    // Another kind starts with fresh, empty answers: they are not mistakes until the author has been there.
    if (questionKindOf(before) !== questionKindOf(next)) untouch(id, [...issueCodesOf('answers'), ...issueCodesOf('delivery')]);
    else touch(id, touchedIssueCodes(before, next));
  };
  const addQuestion = (preset: NewQuestionPreset) => {
    history.breakGroup();
    const created = createQuestion(preset, labels);
    setEditingQuiz((c) => {
      const at = c.questions.findIndex((question) => question.id === selected);
      const questions = [...c.questions];
      questions.splice(at >= 0 ? at + 1 : questions.length, 0, created);
      return { ...c, questions };
    });
    if (preset === 'IMAGE' || preset === 'MEDIA') setMediaQuestion(created.id);
    focusPrompt.current = true;
    // A new question is written in the base language; the translation view has nowhere to put it.
    setLanguageChoice(null);
    select(created.id);
  };
  const duplicate = (id: string) => {
    const source = quiz.questions.find((question) => question.id === id);
    if (!source) return;
    history.breakGroup();
    const copy = duplicateQuestion(source);
    setEditingQuiz((c) => withCopyAfter(c, id, copy));
    select(copy.id);
  };
  const remove = (id: string) => {
    if (quiz.questions.length < 2) return;
    history.breakGroup();
    setEditingQuiz((c) => ({ ...c, questions: c.questions.filter((question) => question.id !== id) }));
    offerUndo(tx('questionDeleted'));
  };
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= quiz.questions.length || from === to) return;
    history.breakGroup();
    setEditingQuiz((c) => ({ ...c, questions: moveInList(c.questions, from, to) }));
  };

  // Keyboard shortcuts read the latest handlers through a ref.
  const actions = useRef({ addQuestion, duplicate, remove, reorder, select });
  actions.current = { addQuestion, duplicate, remove, reorder, select };
  const latest = useRef({ selected, selectedIndex, quiz, history, save, handOverTypedLink });
  latest.current = { selected, selectedIndex, quiz, history, save, handOverTypedLink };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      // A modal (draft offer, discard confirmation, cropper, shortcut list) owns the keyboard; shortcuts must not edit or save behind it.
      const modalOpen = document.querySelector('[aria-modal="true"]') !== null;
      if (modalOpen) {
        // The browser's own Save page and Bookmark must not pop up over the dialog either.
        if ((event.ctrlKey || event.metaKey) && ['s', 'd'].includes(event.key.toLowerCase())) event.preventDefault();
        if (event.key === 'Escape') setShowShortcuts(false);
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      // These shortcuts save the quiz or open another question, taking a typed link's field with them. Only they leave it:
      // the field keeps its own Ctrl+A, Ctrl+C or Ctrl+V.
      if ((mod && ['s', 'd', 'enter'].includes(key)) || (event.altKey && ['delete', 'arrowup', 'arrowdown'].includes(key))) flushSync(() => latest.current.handOverTypedLink());
      const { selected: id, selectedIndex: index, quiz: q, history: h } = latest.current;
      const target = event.target as HTMLElement | null;
      const inText = Boolean(target?.closest('input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=file]), textarea, select'));
      if (mod && key === 's') { event.preventDefault(); void latest.current.save(false); return; }
      if (mod && key === 'enter') { event.preventDefault(); actions.current.addQuestion('CHOICE'); return; }
      // The details page has no question to duplicate, but the browser must not offer a bookmark instead.
      if (mod && key === 'd') { event.preventDefault(); if (index >= 0) actions.current.duplicate(id); return; }
      if (mod && !inText && key === 'z') { event.preventDefault(); if (event.shiftKey) h.redo(); else h.undo(); return; }
      if (mod && !inText && key === 'y') { event.preventDefault(); h.redo(); return; }
      if (event.altKey && key === 'delete' && index >= 0) { event.preventDefault(); actions.current.remove(id); return; }
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        const step = event.key === 'ArrowUp' ? -1 : 1;
        if (event.shiftKey) { if (index >= 0) actions.current.reorder(index, index + step); return; }
        // On the details page the index is -1, so "next" is the first question.
        const next = q.questions[index + step];
        if (next) actions.current.select(next.id);
        return;
      }
      if (event.key === '?' && !inText) { setShowShortcuts(true); return; }
      if (event.key === 'Escape') setShowShortcuts(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A blank new quiz is not "3 problems" yet: stay neutral until the author edits something or tries to save.
  const untouchedNew = !dirty && !submitted && !draftOffer && liveIssues.length > 0 && quiz.title === '' && quiz.questions.length === 1 && quiz.questions[0].text === '';
  const statusText = untouchedNew ? tx('statusNew') : liveIssues.length ? tx('statusIssues', { count: liveIssues.length })
    : dirty ? (draftAt ? tx('statusDraft', { time: timeFormat.format(draftAt) }) : tx('statusUnsaved'))
      : tx('statusSaved');
  const statusClass = untouchedNew ? 'dirty' : liveIssues.length ? 'invalid' : dirty ? 'dirty' : 'valid';
  const minutes = Math.max(1, Math.ceil(totalSeconds(quiz.questions) / 60));
  const questionNumber = Math.max(0, selectedIndex);
  const previewQuestion = current ?? quiz.questions[0];
  const previewQuiz = useMemo(() => localizeQuiz(quiz, activeLanguage), [quiz, activeLanguage]);
  const previewShown = previewQuestion ? previewQuiz.questions.find((question) => question.id === previewQuestion.id) : undefined;

  return (
    <main className="page editor-page editor-studio" data-pane={pane}>
      <h1 className="sr-only">{tx('editorHeading')}</h1>
      {draftOffer && (
        <ConfirmDialog
          dismissible={false}
          title={tx('draftFound', { time: timeFormat.format(draftOffer.savedAt) })}
          confirmLabel={tx('restoreDraft')}
          cancelLabel={tx('dropDraft')}
          onCancel={() => { dropDraft(draftOffer.quiz); setDraftOffer(null); }}
          onConfirm={() => { setEditingQuiz(draftOffer.quiz); setSelected(draftOffer.quiz.questions[0]?.id ?? 'details'); setDraftOffer(null); }}
        />
      )}
      {confirmDiscard && (
        <ConfirmDialog tone="danger" title={t('discardChangesTitle')} body={t('discardChangesBody')}
          confirmLabel={t('discardChanges')} cancelLabel={t('keepEditing')} onCancel={() => setConfirmDiscard(false)} onConfirm={discardEditor} />
      )}

      {saveConflict && (
        // The library holds a newer version: overwriting it must be a choice, never a side effect of Save.
        <ConfirmDialog title={tx('conflictTitle')} body={tx('conflictBody')} cancelLabel={tx('conflictBack')} onCancel={dismissSaveConflict}
          other={{ label: tx('conflictOverwrite'), onSelect: () => void saveEditedQuiz(saveConflict.thenSetup, 'overwrite') }}
          confirmLabel={tx('conflictCopy')} onConfirm={() => void saveEditedQuiz(saveConflict.thenSetup, 'copy')} />
      )}

      <header className="studio-bar">
        <BackLink label={hostRuntime ? tx('backToRoom') : t('backToLibrary')} onClick={leaveEditor} />
        <div className="studio-title">
          <span className="quiz-art" data-color={color} aria-hidden="true"><QuizArtworkIcon icon={icon} /></span>
          <label className="studio-title-field">
            <span className="sr-only">{t('quizTitle')}</span>
            {translating ? <span className={`studio-title-readonly${quiz.title.trim() ? '' : ' is-empty'}`}>{quiz.title.trim() || t('untitledQuiz')}</span> : <input ref={titleRef} value={quiz.title} maxLength={70} onChange={(event) => setEditingQuiz({ ...quiz, title: event.target.value })} placeholder={t('quizTitlePlaceholder')} aria-label={t('quizTitle')} aria-invalid={titleIssue} aria-required="true" aria-describedby={titleIssue ? 'title-error' : undefined} onBlur={() => afterPress(() => setTitleTouched(true))} required />}
            {!translating && <RequiredMark />}
          </label>
          {!translating && <small className="char-counter">{quiz.title.length} / 70</small>}
        </div>
        <div className="studio-tools">
          <button type="button" className="icon-button" disabled={!history.canUndo} onClick={history.undo} aria-label={tx('undo')} title={`${tx('undo')} (Ctrl+Z)`}><Icon name="undo" /></button>
          <button type="button" className="icon-button" disabled={!history.canRedo} onClick={history.redo} aria-label={tx('redo')} title={`${tx('redo')} (Ctrl+Shift+Z)`}><Icon name="redo" /></button>
          <button type="button" className="icon-button" onClick={() => setAiOpen('build')} aria-label={tx('aiOpen')} title={tx('aiOpen')}><Icon name="sparkle" /></button>
          <button type="button" className="icon-button shortcuts-button" onClick={() => setShowShortcuts(true)} aria-label={tx('shortcuts')} title={`${tx('shortcuts')} (?)`}><Icon name="keyboard" /></button>
        </div>
      </header>
      {titleIssue && <p id="title-error" className="form-error field-error" role="alert">{t('issue_title')}</p>}

      <nav className="studio-tabs" aria-label={tx('tabEdit')}>
        <button type="button" className="tab-list" aria-pressed={pane === 'list'} onClick={() => setPane('list')}><Icon name="list" /> {tx('tabQuestions')}</button>
        <button type="button" aria-pressed={pane === 'edit'} onClick={() => setPane('edit')}><Icon name="edit" /> {tx('tabEdit')}</button>
        <button type="button" aria-pressed={pane === 'preview'} onClick={() => setPane('preview')}><Icon name="visibility" /> {tx('tabPreview')}</button>
      </nav>

      <LanguageBar quiz={quiz} active={activeLanguage} locale={locale} tl={tl} onSelect={(language) => setLanguageChoice(language)} onAdd={addTranslation} onRemove={removeTranslation} />

      <div className="studio-body">
        <QuestionSidebar
          locale={locale}
          questions={quiz.questions}
          selected={selected}
          invalid={invalidIds}
          icon={icon}
          color={color}
          quizTitle={quiz.title}
          summary={tx('questionsSummary', { questions: formatQuestionCount(quiz.questions.length, locale), minutes })}
          t={t}
          tx={tx}
          kindLabel={(kind) => t(KIND_LABEL[kind])}
          onSelect={select}
          onReorder={reorder}
          onAdd={addQuestion}
          onAi={() => setAiOpen('build')}
          onDuplicate={duplicate}
          onDelete={remove}
        />

        <section className="studio-main" aria-live="off">
          {pendingUploads.length ? <label className="button button-quiet file-button">{t('uploadMissingMedia')}<input type="file" multiple accept="audio/*,video/mp4,video/webm" onChange={(event) => void media.track(uploadPendingMediaFiles(event))} /></label> : null}
          {!translating && !draftOffer && isBlankQuiz(quiz) && <TemplateStrip locale={locale} tx={tx} onPick={applyTemplate} />}
          {translating ? (
            <TranslationForm quiz={quiz} language={activeLanguage} question={selected === 'details' ? null : current ?? null} index={questionNumber} locale={locale} tl={tl} tx={tx} onStep={step} onChange={(translation) => setTranslation(activeLanguage, translation)} />
          ) : selected === 'details' || !current ? (
            <DetailsForm quiz={quiz} icon={icon} color={color} locale={locale} t={t} tx={tx} tl={tl} onChange={setEditingQuiz} onBaseLanguage={changeBaseLanguage} />
          ) : (
            <div className={`question-editor${shownCodes(current.id).size ? ' has-issues' : ''}`}>
              <QuestionHeader question={current} index={questionNumber} total={quiz.questions.length} tx={tx} onStep={step} onDuplicate={() => duplicate(current.id)} onDelete={() => remove(current.id)} />
              <QuestionForm
                locale={locale}
                language={baseLanguage}
                key={current.id}
                ref={promptRef}
                question={current}
                index={questionNumber}
                issueCodes={shownCodes(current.id)}
                onTouchSection={(section) => afterPress(() => {
                  // The click that left the section may have picked another type: its answers are new, not forgotten.
                  const now = latest.current.quiz.questions.find((question) => question.id === current.id);
                  if (section === 'prompt' || !now || questionKindOf(now) === questionKindOf(current)) touch(current.id, issueCodesOf(section));
                })}
                startWithMedia={current.id === mediaQuestion}
                pendingMedia={pendingUploads.find((item) => item.questionId === current.id)}
                t={t}
                tx={tx}
                onChange={(next, optionOrder) => patchQuestion(current.id, next, optionOrder)}
                media={media}
              />
            </div>
          )}
          {submitted && <IssueSummary issues={liveIssues} t={t} tx={tx} onGo={goToIssue} />}
        </section>

        {previewQuestion && <QuestionPreview locale={locale} question={previewShown ?? previewQuestion} index={Math.max(0, quiz.questions.indexOf(previewQuestion))} total={quiz.questions.length} quizTitle={previewQuiz.title} tx={tx} t={t} />}
      </div>


      {draggingMedia && intakeQuestion && <p className="media-drop-hint" role="status">{tx('intakeDrop', { number: questionNumber + 1 })}</p>}

      <footer ref={footerRef} className="studio-footer">
        <span className={`schema-status ${statusClass}`} role="status">{statusText}</span>
        {/* Over an open Room every save goes back to it. */}
        {!hostRuntime && <button type="button" className="button button-quiet" onClick={() => void save(false)}>{t('saveQuiz')}</button>}
        <button type="button" className="button button-primary" onClick={() => void save(true)}>{t('saveAndUseInRoom')} <Icon name="arrowForward" /></button>
      </footer>

      {/* A found draft is answered first: the helper then starts from the quiz that is really being edited. */}
      {aiOpen && !draftOffer && (
        <AiSheet quiz={quiz} locale={locale} t={t} initialTab={aiOpen} draft={aiDraft} onDraft={(patch) => setAiDraft((current) => ({ ...current, ...patch }))} onApply={applyGenerated} onClose={() => setAiOpen(null)}
          onCopied={(key) => notify.show({ message: t(key), tone: 'success' })} onCopyFailed={(key) => notify.show({ message: t(key), tone: 'error' })} />
      )}

      {showShortcuts && <ShortcutsDialog tx={tx} onClose={() => setShowShortcuts(false)} />}
    </main>
  );
}
