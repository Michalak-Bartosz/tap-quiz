import { useDeferredValue, useMemo, useState } from 'react';
import type { Locale, TranslationKey } from '../../i18n';
import { formatQuestionCount } from '../../i18n';
import { inspectReply, type ReplySummary } from '../../ai/inspectReply';
import { docsUrl } from '../../ai/quizFormat';
import type { PasteImportResult } from '../../app/useQuizLibrary';
import { Icon } from '../../ui/Icon';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
const KIND_LABELS = {
  CHOICE: 'kindChoice', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral',
} as const satisfies Record<string, TranslationKey>;

export function PasteStep({ locale, t, importQuizText, onCopy, onClipboardFailed, onLibrary, onBack }: {
  locale: Locale;
  t: Translate;
  importQuizText: (text: string, options?: { skipBroken?: boolean }) => Promise<PasteImportResult>;
  onCopy: (text: string, success: TranslationKey) => void;
  onClipboardFailed: () => void;
  onLibrary: () => void;
  onBack: () => void;
}) {
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<PasteImportResult | null>(null);
  // The reply is checked as it is pasted, so the person sees what is wrong (or that all is well) before pressing Import.
  const deferredPasted = useDeferredValue(pasted);
  const inspection = useMemo(() => inspectReply(deferredPasted, t, docsUrl()), [deferredPasted, t]);

  const submit = async (skipBroken = false) => setResult(pasted.trim() ? await importQuizText(pasted, { skipBroken }) : { ok: false, kind: 'empty', problems: [], fixRequest: '' });
  const pasteFromClipboard = async () => {
    try {
      setPasted(await navigator.clipboard.readText());
      setResult(null);
    } catch {
      onClipboardFailed();
    }
  };
  const brokenText = (kind: 'noJson' | 'syntax' | 'truncated', detail?: string) => kind === 'noJson' ? t('aiErrNoJson') : kind === 'truncated' ? t('aiErrTruncated') : t('aiErrSyntax', { detail: detail ?? '' });
  const describe = (summary: ReplySummary[]) => summary.map((entry) =>
    `“${entry.title}”: ${formatQuestionCount(entry.questions, locale)} (${entry.kinds.map((kind) => t(KIND_LABELS[kind])).join(', ')})`).join('; ');
  const problemsFor = inspection.state === 'invalid' ? inspection : undefined;
  const fixRequest = inspection.state === 'invalid' || inspection.state === 'broken' ? inspection.fixRequest : '';

  return (
    <section className="ai-panel panel" role="tabpanel" id="ai-panel-paste" aria-labelledby="ai-tab-paste">
      {result?.ok ? (
        <div className="ai-success" role="status">
          <span className="ai-badge ok" aria-hidden="true"><Icon name="check" /></span>
          <h2>{t('aiImported', { title: result.title })}</h2>
          <div className="button-row">
            <button className="button button-primary" onClick={onLibrary}>{t('aiPlayNow')} <Icon name="arrowForward" /></button>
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
                <button className="button button-primary" onClick={() => onCopy(fixRequest, 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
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
            <button className="button button-quiet" onClick={onBack}><Icon name="arrowBack" /> {t('aiTabBuild')}</button>
          </div>
        </>
      )}
    </section>
  );
}
