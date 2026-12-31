import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Quiz } from '../../domain';
import type { Locale, TranslationKey } from '../../i18n';
import { formatQuestionCount } from '../../i18n';
import { inspectReply, type ReplySummary } from '../../ai/inspectReply';
import { docsUrl } from '../../ai/quizFormat';
import { MediaReport, mediaFix } from './MediaReport';
import { useMediaCheck } from './useMediaCheck';
import { isBroken } from '../../ai/checkMedia';
import { withPlayableCopies } from '../wikiCopies';
import { Icon } from '../../ui/Icon';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
const KIND_LABELS = {
  CHOICE: 'kindChoice', MULTI: 'kindMulti', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral',
} as const satisfies Record<string, TranslationKey>;

export type PromptScope = 'quiz' | 'add';

export function PasteStep({ locale, scope, t, pasted, onPasted, onApply, onCopy, onClipboardFailed, onBack }: {
  locale: Locale;
  scope: PromptScope;
  t: Translate;
  pasted: string;
  onPasted: (text: string) => void;
  onApply: (quizzes: Quiz[]) => void;
  onCopy: (text: string, success: TranslationKey) => void;
  onClipboardFailed: () => void;
  onBack: () => void;
}) {
  // The reply is checked as it is pasted, so the person sees what is wrong (or that all is well) before using it.
  const deferredPasted = useDeferredValue(pasted);
  const inspection = useMemo(() => inspectReply(deferredPasted, t, docsUrl()), [deferredPasted, t]);
  const settled = deferredPasted === pasted;
  const ready = settled && inspection.state === 'ready' ? inspection.quizzes : undefined;

  // A wiki's copies are asked for first; nothing is applied from a sheet closed in the meantime.
  const [applying, setApplying] = useState(false);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);
  const apply = async (quizzes: Quiz[]) => {
    setApplying(true);
    const copied = await withPlayableCopies(quizzes);
    if (shown.current) onApply(copied);
  };

  const pasteFromClipboard = async () => {
    try {
      onPasted(await navigator.clipboard.readText());
    } catch {
      onClipboardFailed();
    }
  };
  const brokenText = (kind: 'noJson' | 'syntax' | 'truncated', detail?: string) => kind === 'noJson' ? t('aiErrNoJson') : kind === 'truncated' ? t('aiErrTruncated') : t('aiErrSyntax', { detail: detail ?? '' });
  const openQuote = locale === 'pl' ? '„' : '“';
  const describe = (summary: ReplySummary[]) => summary.map((entry) =>
    `${openQuote}${entry.title}”: ${formatQuestionCount(entry.questions, locale)} (${entry.kinds.map((kind) => t(KIND_LABELS[kind])).join(', ')})`).join('; ');
  const problemsFor = inspection.state === 'invalid' ? inspection : undefined;
  const media = useMediaCheck(inspection.state === 'ready' ? inspection.quizzes : problemsFor?.salvage?.quizzes, problemsFor?.salvage?.dropped);
  // With links to fix, asking for new ones is the main action.
  const brokenLinks = media.silent.length > 0 || Object.values(media.results).some(isBroken);
  const fixRequest = inspection.state === 'invalid' || inspection.state === 'broken' ? inspection.fixRequest : '';

  return (
    <section className="ai-panel" role="tabpanel" id="ai-panel-paste" aria-labelledby="ai-tab-paste">
      <label className="ai-paste-label">{t('aiPasteLabel')}
        <textarea className={`ai-paste${inspection.state === 'empty' ? '' : ' is-checked'}`} value={pasted} rows={12} spellCheck={false}
          onChange={(event) => onPasted(event.target.value)} placeholder={t('aiPastePlaceholder')} />
        <small className="small-note">{t('aiPasteHint')}</small>
      </label>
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
            <button className="button button-primary" onClick={() => onCopy([fixRequest, mediaFix(media)].filter(Boolean).join('\n\n'), 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
            {problemsFor?.salvage && settled && (
              <button className="button button-quiet" disabled={applying} onClick={() => void apply(problemsFor.salvage!.quizzes)}>
                {t('aiImportValid', { kept: problemsFor.salvage.summary[0].questions, skipped: problemsFor.salvage.dropped.length })}
              </button>
            )}
          </div>
          {problemsFor?.salvage && <small className="small-note">{t('aiImportValidHint')}</small>}
        </div>
      )}
      <MediaReport check={media} t={t} />
      <div className={`button-row${inspection.state === 'ready' ? ' is-ready' : ''}`}>
        {/* Below a long list of recordings it would be off the screen. With problems above, their button asks for the links
            too: two buttons would each copy half. */}
        {brokenLinks && !problemsFor && <button type="button" className="button button-primary" onClick={() => onCopy(mediaFix(media), 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>}
        <button className={`button ${brokenLinks ? 'button-quiet' : 'button-primary'}`} onClick={() => ready && void apply(ready)} disabled={!ready || applying}><Icon name="check" /> {t(scope === 'add' ? 'aiApplyAdd' : 'aiApplyQuiz')}</button>
        <button className="button button-quiet" onClick={() => void pasteFromClipboard()}><Icon name="contentCopy" /> {t('aiPasteClipboard')}</button>
        <button className="button button-quiet" onClick={onBack}><Icon name="arrowBack" /> {t('aiTabBuild')}</button>
      </div>
    </section>
  );
}
