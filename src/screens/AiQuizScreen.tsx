import { useDeferredValue, useMemo, useState } from 'react';
import { QUESTION_KINDS, QUIZ_LANGUAGES, type QuizLanguage } from '../domain';
import type { TranslationKey } from '../i18n';
import { DIFFICULTIES, buildPrompt, type Difficulty } from '../ai/buildPrompt';
import { PROMPT_DELIVERIES, PROMPT_KINDS, type PromptDelivery, type PromptKind, type PromptRules } from '../ai/promptHints';
import { ROOM_PRESET_IDS, ROOM_PRESET_LABELS } from '../game/rulePresets';
import { QUIZ_FORMAT_TEXT, docsUrl } from '../ai/quizFormat';
import { inspectReply, type ReplySummary } from '../ai/inspectReply';
import { PROMPT_SCENARIOS, matchingScenario, type PromptScenario } from '../ai/scenarios';
import { formatQuestionCount } from '../i18n';
import type { PasteImportResult } from '../app/useQuizLibrary';
import type { AppModel } from '../app/useAppModel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { CheckRow } from '../ui/CheckRow';
import { LabelWithTip } from '../ui/InfoTip';

const LANGUAGE_NAMES: Record<QuizLanguage, string> = { en: 'English', pl: 'Polski' };
const KIND_LABELS: Record<PromptKind, TranslationKey> = {
  CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral',
};
const DELIVERY_LABELS: Record<PromptDelivery, TranslationKey> = { buzzer: 'aiDeliveryBuzzer', single: 'aiDeliverySingle' };
const DIFFICULTY_LABELS: Record<Difficulty, TranslationKey> = {
  easy: 'aiDifficultyEasy', medium: 'aiDifficultyMedium', hard: 'aiDifficultyHard', mixed: 'aiDifficultyMixed',
};
const ASSISTANTS = [
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
];

export function AiQuizScreen({ app }: { app: AppModel }) {
  const { aiTab, setAiTab, importQuizText, locale, setNotice, setScreen, t } = app;
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState<QuizLanguage>(locale);
  const [translateTo, setTranslateTo] = useState<QuizLanguage | ''>('');
  // Raw text, so typing "25" does not snap to 3 after the first digit; the prompt uses the clamped value and the field settles on blur.
  const [countText, setCountText] = useState('10');
  const count = Math.min(30, Math.max(3, Math.round(Number(countText)) || 10));
  const [difficulty, setDifficulty] = useState<Difficulty>('mixed');
  const [kinds, setKinds] = useState<PromptKind[]>([...QUESTION_KINDS]);
  const [rules, setRules] = useState<PromptRules>('auto');
  const [deliveries, setDeliveries] = useState<PromptDelivery[]>([]);
  const [musicClips, setMusicClips] = useState(false);
  const [notes, setNotes] = useState('');
  const [useMedia, setUseMedia] = useState(false);
  const [includeFormat, setIncludeFormat] = useState(true);
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<PasteImportResult | null>(null);

  const prompt = useMemo(() => buildPrompt({
    topic, language, extraLanguages: translateTo ? [translateTo] : [], count, difficulty, kinds, notes, useMedia,
    rules, deliveries, musicClips, includeFormat, docsUrl: docsUrl(), formatText: QUIZ_FORMAT_TEXT, locale,
  }), [topic, language, translateTo, count, difficulty, kinds, notes, useMedia, rules, deliveries, musicClips, includeFormat, locale]);

  const copy = async (text: string, success: TranslationKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(t(success), 'success');
    } catch {
      setNotice(t('aiCopyFailed'), 'error');
    }
  };
  const scenario = matchingScenario({ kinds, rules, deliveries, musicClips });
  const applyScenario = (next: PromptScenario | undefined) => {
    setKinds(next?.kinds ?? [...QUESTION_KINDS]);
    setRules(next?.rules ?? 'auto');
    setDeliveries(next?.deliveries ?? []);
    setMusicClips(next?.musicClips ?? false);
    if (next) setCountText(String(next.count));
  };
  const toggleKind = (kind: PromptKind) => setKinds((current) => current.includes(kind)
    ? current.length > 1 ? current.filter((entry) => entry !== kind) : current
    : PROMPT_KINDS.filter((entry) => entry === kind || current.includes(entry)));
  const toggleDelivery = (delivery: PromptDelivery) => setDeliveries((current) => current.includes(delivery)
    ? current.filter((entry) => entry !== delivery)
    : PROMPT_DELIVERIES.filter((entry) => entry === delivery || current.includes(entry)));
  const changed = difficulty !== 'mixed' || kinds.length !== QUESTION_KINDS.length || kinds.includes('ORAL') || rules !== 'auto' || deliveries.length > 0 || musicClips;
  // The reply is checked as it is pasted, so the person sees what is wrong (or that all is well) before pressing Import.
  const deferredPasted = useDeferredValue(pasted);
  const inspection = useMemo(() => inspectReply(deferredPasted, t, docsUrl()), [deferredPasted, t]);
  const submit = async (skipBroken = false) => setResult(pasted.trim() ? await importQuizText(pasted, { skipBroken }) : { ok: false, kind: 'empty', problems: [], fixRequest: '' });
  const pasteFromClipboard = async () => {
    try {
      setPasted(await navigator.clipboard.readText());
      setResult(null);
    } catch {
      setNotice(t('aiClipboardFailed'), 'error');
    }
  };
  const brokenText = (kind: 'noJson' | 'syntax' | 'truncated', detail?: string) => {
    switch (kind) {
      case 'noJson': return t('aiErrNoJson');
      case 'truncated': return t('aiErrTruncated');
      default: return t('aiErrSyntax', { detail: detail ?? '' });
    }
  };
  const describe = (summary: ReplySummary[]) => summary.map((entry) =>
    `“${entry.title}”: ${formatQuestionCount(entry.questions, locale)} (${entry.kinds.map((kind) => t(KIND_LABELS[kind])).join(', ')})`).join('; ');
  const problemsFor = inspection.state === 'invalid' ? inspection : undefined;
  const fixRequest = inspection.state === 'invalid' || inspection.state === 'broken' ? inspection.fixRequest : '';

  return (
    <main className="page ai-page">
      <BackLink label={t('backToLibrary')} onClick={() => setScreen('library')} />
      <div className="ai-heading">
        <span className="ai-badge" aria-hidden="true"><Icon name="sparkle" /></span>
        <div>
          <p className="eyebrow">{t('aiEyebrow')}</p>
          <h1>{t('aiTitle')}</h1>
          <p className="lede">{t('aiLede')}</p>
        </div>
      </div>
      <div className="ai-tabs" role="tablist">
        {(['build', 'paste'] as const).map((tab) => (
          <button key={tab} role="tab" id={`ai-tab-${tab}`} aria-selected={aiTab === tab} aria-controls={`ai-panel-${tab}`}
            className={`ai-tab ${aiTab === tab ? 'active' : ''}`} tabIndex={aiTab === tab ? 0 : -1} onClick={() => setAiTab(tab)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
              event.preventDefault();
              const next = event.key === 'Home' ? 'build' : event.key === 'End' ? 'paste' : tab === 'build' ? 'paste' : 'build';
              setAiTab(next);
              document.getElementById(`ai-tab-${next}`)?.focus();
            }}>{t(tab === 'build' ? 'aiTabBuild' : 'aiTabPaste')}</button>
        ))}
      </div>

      {aiTab === 'build' && (
        <section className="ai-panel panel" role="tabpanel" id="ai-panel-build" aria-labelledby="ai-tab-build">
          <div className="ai-form">
            <label className="ai-wide">{t('aiTopic')}
              <input value={topic} maxLength={160} onChange={(event) => setTopic(event.target.value)} placeholder={t('aiTopicPlaceholder')} />
            </label>
            <div className="field-group"><span id="ai-lang-label">{t('aiQuizLanguage')}</span>
              <Select labelledBy="ai-lang-label" value={language} onChange={setLanguage}
                options={QUIZ_LANGUAGES.map((entry) => ({ value: entry, label: LANGUAGE_NAMES[entry] }))} /></div>
            <label>{t('aiQuestionCount')}
              <input type="number" min={3} max={30} value={countText} onChange={(event) => setCountText(event.target.value)} onBlur={() => setCountText(String(count))} />
            </label>
            <div className="field-group ai-wide"><LabelWithTip id="ai-scenario-label" label={t('aiScenario')} tip={t('aiScenarioHint')} />
              <div className="ai-chips" role="group" aria-labelledby="ai-scenario-label">
                <button type="button" className={`ai-chip ${scenario ? '' : 'active'}`} aria-pressed={!scenario} onClick={() => applyScenario(undefined)}>{t('aiScenarioCustom')}</button>
                {PROMPT_SCENARIOS.map((entry) => (
                  <button key={entry.id} type="button" className={`ai-chip ${scenario?.id === entry.id ? 'active' : ''}`} aria-pressed={scenario?.id === entry.id} onClick={() => applyScenario(entry)}>{t(ROOM_PRESET_LABELS[entry.id])}</button>
                ))}
              </div></div>
            <details className="room-advanced ai-wide ai-more">
              <summary>{t('aiMoreOptions')}<small>{t(DIFFICULTY_LABELS[difficulty])}{changed ? ` · ${kinds.length}/${PROMPT_KINDS.length}` : ''}</small></summary>
              <div className="ai-form ai-more-body">
            <div className="field-group"><span id="ai-trans-label">{t('aiTranslateTo')}</span>
              <Select labelledBy="ai-trans-label" value={translateTo} onChange={(value) => setTranslateTo(value)}
                options={[{ value: '', label: t('aiTranslateNone') } as { value: QuizLanguage | ''; label: string },
                  ...QUIZ_LANGUAGES.filter((entry) => entry !== language).map((entry) => ({ value: entry, label: LANGUAGE_NAMES[entry] }))]} /></div>
            <div className="field-group"><span id="ai-diff-label">{t('aiDifficulty')}</span>
                <div className="ai-chips" role="group" aria-labelledby="ai-diff-label">
                  {DIFFICULTIES.map((entry) => (
                    <button key={entry} type="button" className={`ai-chip ${difficulty === entry ? 'active' : ''}`} aria-pressed={difficulty === entry} onClick={() => setDifficulty(entry)}>{t(DIFFICULTY_LABELS[entry])}</button>
                  ))}
                </div></div>
              <div className="field-group ai-wide"><span id="ai-kinds-label">{t('aiKinds')}</span>
                <div className="ai-chips" role="group" aria-labelledby="ai-kinds-label">
                  {PROMPT_KINDS.map((kind) => (
                    <button key={kind} type="button" className={`ai-chip ${kinds.includes(kind) ? 'active' : ''}`} aria-pressed={kinds.includes(kind)} onClick={() => toggleKind(kind)}>{t(KIND_LABELS[kind])}</button>
                  ))}
                </div></div>
              <div className="field-group"><LabelWithTip id="ai-rules-label" label={t('aiRules')} tip={t('aiRulesHint')} />
                <Select labelledBy="ai-rules-label" value={rules} onChange={setRules}
                  options={[{ value: 'auto', label: t('aiRulesAuto') }, ...ROOM_PRESET_IDS.map((id) => ({ value: id, label: t(ROOM_PRESET_LABELS[id]) })),
                    { value: 'none', label: t('aiRulesNone') }] as { value: PromptRules; label: string }[]} /></div>
              <div className="field-group"><LabelWithTip id="ai-delivery-label" label={t('aiDeliveries')} tip={t('aiDeliveriesHint')} />
                <div className="ai-chips" role="group" aria-labelledby="ai-delivery-label">
                  {PROMPT_DELIVERIES.map((delivery) => (
                    <button key={delivery} type="button" className={`ai-chip ${deliveries.includes(delivery) ? 'active' : ''}`} aria-pressed={deliveries.includes(delivery)} onClick={() => toggleDelivery(delivery)}>{t(DELIVERY_LABELS[delivery])}</button>
                  ))}
                </div></div>
              <label className="ai-wide">{t('aiNotes')}
                <input value={notes} maxLength={600} onChange={(event) => setNotes(event.target.value)} placeholder={t('aiNotesPlaceholder')} />
              </label>
              <CheckRow card className="ai-wide" checked={useMedia} onChange={setUseMedia} label={t('aiUseMedia')} tip={t('aiUseMediaHint')} />
              <CheckRow card className="ai-wide" checked={musicClips} onChange={setMusicClips} label={t('aiMusicClips')} tip={t('aiMusicClipsHint')} />
              <CheckRow card className="ai-wide" checked={includeFormat} onChange={setIncludeFormat} label={t('aiIncludeFormat')} tip={t('aiIncludeFormatHint')} />
                </div>
            </details>
          </div>
          <div className="ai-prompt">
            <div className="ai-prompt-head"><h2>{t('aiPromptTitle')}</h2>
              <a className="text-button" href={docsUrl()} target="_blank" rel="noopener noreferrer">{t('aiDocsLink')} <Icon name="arrowOutward" /></a></div>
            <textarea className="ai-prompt-text" readOnly value={prompt} aria-label={t('aiPromptTitle')} rows={9} onFocus={(event) => event.currentTarget.select()} />
            <div className="button-row">
              <button className="button button-primary" onClick={() => void copy(prompt, 'aiPromptCopied')}><Icon name="contentCopy" /> {t('aiCopyPrompt')}</button>
              {ASSISTANTS.map((assistant) => (
                <a key={assistant.name} className="button button-quiet" href={assistant.url} target="_blank" rel="noopener noreferrer">{t('aiOpenAssistant', { name: assistant.name })} <Icon name="arrowOutward" /></a>
              ))}
              <button className="button button-quiet" onClick={() => setAiTab('paste')}>{t('aiNextStep')} <Icon name="arrowForward" /></button>
            </div>
          </div>
        </section>
      )}

      {aiTab === 'paste' && (
        <section className="ai-panel panel" role="tabpanel" id="ai-panel-paste" aria-labelledby="ai-tab-paste">
          {result?.ok ? (
            <div className="ai-success" role="status">
              <span className="ai-badge ok" aria-hidden="true"><Icon name="check" /></span>
              <h2>{t('aiImported', { title: result.title })}</h2>
              <div className="button-row">
                <button className="button button-primary" onClick={() => setScreen('library')}>{t('aiPlayNow')} <Icon name="arrowForward" /></button>
                <button className="button button-quiet" onClick={() => { setPasted(''); setResult(null); }}>{t('aiImportAnother')}</button>
              </div>
            </div>
          ) : (
            <>
              <label className="ai-paste-label">{t('aiPasteLabel')}
                <textarea className="ai-paste" value={pasted} rows={12} spellCheck={false}
                  onChange={(event) => { setPasted(event.target.value); setResult(null); }} placeholder={t('aiPastePlaceholder')} />
                <small className="small-note">{t('aiPasteHint')}</small>
              </label>
              {result && !result.ok && result.kind === 'empty' && <p className="form-error" role="alert">{t('aiErrEmpty')}</p>}
              {result && !result.ok && result.kind === 'storage' && <p className="form-error" role="alert">{t('aiErrStorage')}</p>}
              {inspection.state === 'ready' && (
                <p className="ai-ready" role="status"><Icon name="check" /> <span>{t('aiPreviewReady', { summary: describe(inspection.summary) })}</span></p>
              )}
              {(inspection.state === 'broken' || inspection.state === 'invalid') && (
                <div className="ai-problems" role="alert">
                  <h2>{t('aiProblemsTitle')}</h2>
                  <p>{inspection.state === 'broken' ? brokenText(inspection.kind, inspection.detail) : t('aiProblemsLede')}</p>
                  {problemsFor && <ul>
                    {problemsFor.problems.map((problem) => (
                      <li key={`${problem.path}-${problem.raw}`}>
                        <strong>{problem.question !== undefined ? t('aiProblemQuestion', { number: problem.question }) : t('aiProblemQuiz')}</strong>
                        <code>{problem.path}</code>
                        <span>{problem.message}</span>
                      </li>
                    ))}
                  </ul>}
                  <div className="button-row">
                    <button className="button button-primary" onClick={() => void copy(fixRequest, 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
                    {problemsFor?.salvage && (
                      <button className="button button-quiet" onClick={() => void submit(true)}>
                        {t('aiImportValid', { kept: problemsFor.salvage.summary[0].questions, skipped: problemsFor.salvage.dropped.length })}
                      </button>
                    )}
                  </div>
                  {problemsFor?.salvage && <small className="small-note">{t('aiImportValidHint')}</small>}
                </div>
              )}
              <div className="button-row">
                <button className="button button-primary" onClick={() => void submit()} disabled={inspection.state === 'broken'}><Icon name="upload" /> {t('aiImportAction')}</button>
                <button className="button button-quiet" onClick={() => void pasteFromClipboard()}><Icon name="contentCopy" /> {t('aiPasteClipboard')}</button>
                <button className="button button-quiet" onClick={() => setAiTab('build')}><Icon name="arrowBack" /> {t('aiTabBuild')}</button>
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}
