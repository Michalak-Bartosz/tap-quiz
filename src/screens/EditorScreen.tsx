import { useEffect, useMemo, useRef, useState } from 'react';
import { ROOM_PRESET_IDS, ROOM_PRESET_LABELS } from '../rulePresets';
import { questionKindOf, baseLanguageOf, collectQuizIssues, copyQuestionTranslation, emptyTranslation, localizeQuiz, optionOrderAfterKindChange, pruneTranslations, quizLanguages, reorderOptionTranslations, resolvePendingUploads, QUIZ_LANGUAGES, type QuestionKind, type QuizLanguage, type QuizTranslation } from '../domain';
import { formatQuestionCount, type TranslationKey } from '../i18n';
import type { AppModel } from '../app/useAppModel';
import { quizColorFor, quizIconFor } from '../app/quizVisuals';
import { Icon } from '../ui/Icon';
import { ConfirmDialog, useErrorToast, useNotify } from '../ui/notify';
import { QuizAppearancePicker } from '../components/QuizAppearancePicker';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { useEditorText } from '../editor/editorText';
import { useEditHistory } from '../editor/useEditHistory';
import { clearEditorDraft, readEditorDraft, writeEditorDraft } from '../editor/draftStorage';
import { QuestionSidebar } from '../editor/QuestionSidebar';
import { QuestionForm } from '../editor/QuestionForm';
import { QuestionPreview } from '../editor/QuestionPreview';
import { LanguageBar } from '../editor/LanguageBar';
import { TranslationForm } from '../editor/TranslationForm';
import { languageName, useTranslationText } from '../editor/translationText';
import { Select } from '../ui/Select';
import { createQuestion, duplicateQuestion, moveInList, totalSeconds, touchedIssueCodes, type NewQuestionPreset } from '../editor/questionOps';

type Pane = 'list' | 'edit' | 'preview';
const KIND_LABEL: Record<QuestionKind, TranslationKey> = { CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral' };

export function EditorScreen({ app }: { app: AppModel }) {
  const { confirmDiscard, discardEditor, editorDirty: dirty, editingQuiz: quiz, editingQuizColor: color, editingQuizIcon: icon, editorBaseline, editorError, editorIssues, leaveEditor, locale, saveEditedQuiz, setConfirmDiscard, setEditingQuiz, t, uploadPendingMediaFiles, uploadQuestionMedia } = app;
  const tx = useEditorText(locale);
  const tl = useTranslationText(locale);
  const [languageChoice, setLanguageChoice] = useState<QuizLanguage | null>(null);
  const history = useEditHistory(quiz, setEditingQuiz);
  const [selected, setSelected] = useState<string>(quiz.questions[0]?.id ?? 'details');
  const [pane, setPane] = useState<Pane>('edit');
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const notify = useNotify();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [draftAt, setDraftAt] = useState<number | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const focusPrompt = useRef(false);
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
  const titleIssue = liveIssues.some((issue) => issue.code === 'title') && (submitted || quiz.title.length > 0);

  const touch = (id: string, codes: string[]) => setTouched((previous) => {
    const next = new Set(previous);
    for (const code of codes) next.add(`${id}:${code}`);
    return next;
  });

  // After a failed save, jump to the first problem.
  useEffect(() => {
    if (!editorIssues.length) return;
    const first = editorIssues.find((issue) => issue.questionIndex !== undefined);
    if (first?.questionIndex !== undefined) {
      const id = quiz.questions[first.questionIndex]?.id;
      if (id) { setSelected(id); setPane('edit'); }
    } else titleRef.current?.focus();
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

  // Save failures and validation problems are shown as toasts so they are seen even when the form is scrolled.
  useErrorToast('editor-error', editorError);
  useEffect(() => {
    if (editorIssues.length) notify.show({ id: 'editor-issues', message: tx('statusIssues', { count: editorIssues.length }), tone: 'error' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorIssues, notify]);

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
    notify.show({ message: tl('translationRemoved'), action: { label: tx('undo'), onClick: () => history.undo() } });
  };
  const changeBaseLanguage = (language: QuizLanguage) => setEditingQuiz((c) => quizLanguages(c).includes(language) ? localizeQuiz(c, language) : { ...c, language });
  const labels = { trueLabel: t('trueLabel'), falseLabel: t('falseLabel') };
  const select = (id: string) => { setSelected(id); setPane('edit'); };
  const patchQuestion = (id: string, next: typeof quiz.questions[number], optionOrder?: number[]) => {
    const before = quiz.questions.find((question) => question.id === id);
    setEditingQuiz((c) => ({
      ...c,
      questions: c.questions.map((question) => question.id === id ? next : question),
      ...(c.translations && (optionOrder || (before && questionKindOf(before) !== questionKindOf(next)))
        ? { translations: reorderOptionTranslations(c.translations, id, optionOrder ?? (before ? optionOrderAfterKindChange(before, next) : [])) }
        : {}),
    }));
    if (before) touch(id, touchedIssueCodes(before, next));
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
    focusPrompt.current = true;
    select(created.id);
    notify.show({ message: tx('questionAdded'), tone: 'success' });
  };
  const duplicate = (id: string) => {
    const source = quiz.questions.find((question) => question.id === id);
    if (!source) return;
    history.breakGroup();
    const copy = duplicateQuestion(source);
    setEditingQuiz((c) => {
      const at = c.questions.findIndex((question) => question.id === id);
      const questions = [...c.questions];
      questions.splice(at + 1, 0, copy);
      return { ...c, questions, ...(c.translations ? { translations: copyQuestionTranslation(c.translations, id, copy.id) } : {}) };
    });
    select(copy.id);
  };
  const remove = (id: string) => {
    if (quiz.questions.length < 2) return;
    history.breakGroup();
    setEditingQuiz((c) => ({ ...c, questions: c.questions.filter((question) => question.id !== id) }));
    notify.show({ message: tx('questionDeleted'), action: { label: tx('undo'), onClick: () => history.undo() } });
  };
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= quiz.questions.length || from === to) return;
    history.breakGroup();
    setEditingQuiz((c) => ({ ...c, questions: moveInList(c.questions, from, to) }));
  };

  // Keyboard shortcuts read the latest handlers through a ref.
  const actions = useRef({ addQuestion, duplicate, remove, reorder, select });
  actions.current = { addQuestion, duplicate, remove, reorder, select };
  const latest = useRef({ selected, selectedIndex, quiz, history, saveEditedQuiz });
  latest.current = { selected, selectedIndex, quiz, history, saveEditedQuiz };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      // A modal (draft offer, discard confirmation, cropper, shortcut list) owns the keyboard; shortcuts must not edit or save behind it.
      const modalOpen = document.querySelector('[aria-modal="true"]') !== null;
      if (modalOpen) {
        if (event.key === 'Escape') setShowShortcuts(false);
        return;
      }
      const { selected: id, selectedIndex: index, quiz: q, history: h } = latest.current;
      const target = event.target as HTMLElement | null;
      const inText = Boolean(target?.closest('input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=file]), textarea, select'));
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 's') { event.preventDefault(); latest.current.saveEditedQuiz(false); return; }
      if (mod && key === 'enter') { event.preventDefault(); actions.current.addQuestion('CHOICE'); return; }
      if (mod && key === 'd' && index >= 0) { event.preventDefault(); actions.current.duplicate(id); return; }
      if (mod && !inText && key === 'z') { event.preventDefault(); if (event.shiftKey) h.redo(); else h.undo(); return; }
      if (mod && !inText && key === 'y') { event.preventDefault(); h.redo(); return; }
      if (event.altKey && key === 'delete' && index >= 0) { event.preventDefault(); actions.current.remove(id); return; }
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        const step = event.key === 'ArrowUp' ? -1 : 1;
        if (event.shiftKey) { if (index >= 0) actions.current.reorder(index, index + step); return; }
        const next = q.questions[(index < 0 ? 0 : index) + step];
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
  const otherIssues = editorIssues.filter((issue) => issue.questionIndex === undefined && issue.code !== 'title');

  return (
    <main className="page editor-page editor-studio" data-pane={pane}>
      <h1 className="sr-only">{tx('editorHeading')}</h1>
      {draftOffer && (
        <ConfirmDialog
          dismissible={false}
          title={tx('draftFound', { time: timeFormat.format(draftOffer.savedAt) })}
          confirmLabel={tx('restoreDraft')}
          cancelLabel={tx('dropDraft')}
          onCancel={() => { clearEditorDraft(quiz.id); setDraftOffer(null); }}
          onConfirm={() => { setEditingQuiz(draftOffer.quiz); setSelected(draftOffer.quiz.questions[0]?.id ?? 'details'); setDraftOffer(null); }}
        />
      )}
      {confirmDiscard && (
        <ConfirmDialog tone="danger" title={t('discardChangesTitle')} body={t('discardChangesBody')}
          confirmLabel={t('discardChanges')} cancelLabel={t('keepEditing')} onCancel={() => setConfirmDiscard(false)} onConfirm={discardEditor} />
      )}

      <header className="studio-bar">
        <button type="button" className="back-link" onClick={leaveEditor}><Icon name="arrowBack" /> {t('backToLibraryArrow')}</button>
        <div className="studio-title">
          <span className="quiz-art" data-color={color} aria-hidden="true"><QuizArtworkIcon icon={icon} /></span>
          <label className="studio-title-field">
            <span className="sr-only">{t('quizTitle')}</span>
            {translating ? <span className="studio-title-readonly">{quiz.title}</span> : <input ref={titleRef} value={quiz.title} maxLength={70} onChange={(event) => setEditingQuiz({ ...quiz, title: event.target.value })} placeholder={t('quizTitlePlaceholder')} aria-label={t('quizTitle')} aria-invalid={titleIssue} required />}
          </label>
          {!translating && <small className="char-counter">{quiz.title.length} / 70</small>}
        </div>
        <div className="studio-tools">
          <button type="button" className="icon-button" disabled={!history.canUndo} onClick={history.undo} aria-label={tx('undo')} title={`${tx('undo')} (Ctrl+Z)`}><Icon name="undo" /></button>
          <button type="button" className="icon-button" disabled={!history.canRedo} onClick={history.redo} aria-label={tx('redo')} title={`${tx('redo')} (Ctrl+Shift+Z)`}><Icon name="redo" /></button>
          <button type="button" className="icon-button" onClick={() => setShowShortcuts(true)} aria-label={tx('shortcuts')} title={`${tx('shortcuts')} (?)`}><Icon name="keyboard" /></button>
        </div>
      </header>
      {titleIssue && <p className="form-error field-error" role="alert">{t('issue_title')}</p>}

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
          tx={tx}
          kindLabel={(kind) => t(KIND_LABEL[kind])}
          onSelect={select}
          onReorder={reorder}
          onAdd={addQuestion}
          onDuplicate={duplicate}
          onDelete={remove}
        />

        <section className="studio-main" aria-live="off">
          {pendingUploads.length ? <label className="button button-quiet file-button">{t('uploadMissingMedia')}<input type="file" multiple accept="audio/*,video/mp4,video/webm" onChange={uploadPendingMediaFiles} /></label> : null}
          {translating ? (
            <TranslationForm quiz={quiz} language={activeLanguage} question={selected === 'details' ? null : current ?? null} index={questionNumber} locale={locale} tl={tl} onChange={(translation) => setTranslation(activeLanguage, translation)} />
          ) : selected === 'details' || !current ? (
            <div className="question-editor details-editor">
              <header className="editor-head"><div><p className="eyebrow">{tx('details')}</p><h2>{tx('detailsTitle')}</h2></div></header>
              <section className="editor-card">
                <label>{t('shortDescription')}<textarea value={quiz.description} maxLength={180} onChange={(event) => setEditingQuiz({ ...quiz, description: event.target.value })} placeholder={t('descriptionPlaceholder')} rows={3} /><small className="char-counter">{quiz.description.length} / 180</small></label>
                <div className="base-language-field">
                  <label id="base-language-label">{tl('baseLanguage')}</label>
                  <Select labelledBy="base-language-label" value={baseLanguage} options={QUIZ_LANGUAGES.map((language) => ({ value: language, label: languageName(language, locale) }))} onChange={changeBaseLanguage} />
                  <small className="field-hint">{tl('baseLanguageHint')}</small>
                </div>
                <div className="base-language-field">
                  <label id="suggested-rules-label">{t('suggestedRules')}</label>
                  <Select labelledBy="suggested-rules-label" value={quiz.suggestedRules ?? 'NONE'} options={[{ value: 'NONE' as const, label: t('suggestedRulesNone') }, ...ROOM_PRESET_IDS.map((id) => ({ value: id, label: t(ROOM_PRESET_LABELS[id]) }))]}
                    onChange={(value) => setEditingQuiz((c) => { const { suggestedRules: _old, ...rest } = c; return value === 'NONE' ? rest : { ...rest, suggestedRules: value }; })} />
                  <small className="field-hint">{t('suggestedRulesHint')}</small>
                </div>
                <QuizAppearancePicker icon={icon} color={color} locale={locale} t={t} onIcon={(next) => setEditingQuiz((c) => ({ ...c, icon: next }))} onColor={(next) => setEditingQuiz((c) => ({ ...c, color: next }))} />
              </section>
            </div>
          ) : (
            <QuestionForm
              locale={locale}
              key={current.id}
              ref={promptRef}
              question={current}
              index={questionNumber}
              total={quiz.questions.length}
              issueCodes={shownCodes(current.id)}
              pendingMedia={pendingUploads.find((item) => item.questionId === current.id)}
              t={t}
              tx={tx}
              onChange={(next, optionOrder) => patchQuestion(current.id, next, optionOrder)}
              onUploadMedia={(file) => void uploadQuestionMedia(current.id, file)}
              onDuplicate={() => duplicate(current.id)}
              onDelete={() => remove(current.id)}
              onMove={(direction) => reorder(selectedIndex, selectedIndex + direction)}
              canDelete={quiz.questions.length > 1}
            />
          )}
          {otherIssues.length > 0 && <ul className="form-error" role="alert">{otherIssues.map((issue, i) => <li key={i}>{t(`issue_${issue.code}` as TranslationKey)}</li>)}</ul>}
        </section>

        {previewQuestion && <QuestionPreview locale={locale} question={previewShown ?? previewQuestion} index={Math.max(0, quiz.questions.indexOf(previewQuestion))} total={quiz.questions.length} quizTitle={previewQuiz.title} tx={tx} t={t} />}
      </div>


      <footer className="studio-footer">
        <span className={`schema-status ${statusClass}`} role="status">{statusText}</span>
        <button type="button" className="button button-quiet" onClick={() => saveEditedQuiz(false)}>{t('saveQuiz')}</button>
        <button type="button" className="button button-primary" onClick={() => saveEditedQuiz(true)}>{t('saveAndUseInRoom')} <Icon name="arrowForward" /></button>
      </footer>

      {showShortcuts && (
        <div className="crop-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowShortcuts(false); }}>
          <div className="crop-dialog shortcuts-dialog" role="dialog" aria-modal="true" aria-label={tx('shortcuts')}>
            <h2>{tx('shortcuts')}</h2>
            <dl>
              {([['Ctrl+S', 'shortcutSave'], ['Ctrl+Z', 'shortcutUndo'], ['Ctrl+Shift+Z', 'shortcutRedo'], ['Ctrl+Enter', 'shortcutAdd'], ['Ctrl+D', 'shortcutDuplicate'], ['Alt+Delete', 'shortcutDelete'], ['Alt+↑ / ↓', 'shortcutNav'], ['Alt+Shift+↑ / ↓', 'shortcutMove']] as const).map(([keys, label]) => (
                <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{tx(label)}</dd></div>
              ))}
            </dl>
            <div className="crop-actions"><button type="button" className="button button-primary" autoFocus onClick={() => setShowShortcuts(false)}>{tx('close')}</button></div>
          </div>
        </div>
      )}
    </main>
  );
}
