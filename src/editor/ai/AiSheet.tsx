import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Quiz } from '../../domain';
import type { Locale, TranslationKey } from '../../i18n';
import { quizLanguages } from '../../domain';
import { Icon } from '../../ui/Icon';
import { PromptBuilder } from './PromptBuilder';
import { PasteStep, type PromptScope } from './PasteStep';
import { isBlankQuiz, promptTarget } from './applyGenerated';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
export type AiTab = 'build' | 'paste';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';

/**
 * The AI helper of the editor: build a prompt for any assistant, paste its answer back, and either replace the quiz
 * being edited or add questions to it. Nothing is sent anywhere and nothing is saved until the author saves the quiz.
 */
export function AiSheet({ quiz, locale, t, initialTab, onApply, onCopyFailed, onCopied, onClose }: {
  quiz: Quiz;
  locale: Locale;
  t: Translate;
  initialTab: AiTab;
  onApply: (scope: PromptScope, generated: Quiz) => void;
  onCopied: (message: TranslationKey) => void;
  onCopyFailed: (message: TranslationKey) => void;
  onClose: () => void;
}) {
  const blank = isBlankQuiz(quiz);
  const [scope, setScope] = useState<PromptScope>(blank ? 'quiz' : 'add');
  const [tab, setTab] = useState<AiTab>(initialTab);
  const dialog = useRef<HTMLDivElement>(null);
  const languages = quizLanguages(quiz);
  const target = useMemo(() => promptTarget(quiz, languages.filter((language) => language !== (quiz.language ?? 'en'))), [quiz, languages]);

  // Everything else in the editor is out of reach (for the keyboard and for screen readers) while the sheet is open.
  useEffect(() => {
    const backdrop = dialog.current?.parentElement;
    const others = Array.from(backdrop?.parentElement?.children ?? []).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== backdrop);
    const before = others.map((element) => element.getAttribute('aria-hidden'));
    for (const element of others) { element.inert = true; element.setAttribute('aria-hidden', 'true'); }
    return () => others.forEach((element, index) => {
      element.inert = false;
      if (before[index] === null) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', before[index] as string);
    });
  }, []);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);

  const copy = async (text: string, success: TranslationKey) => {
    try {
      await navigator.clipboard.writeText(text);
      onCopied(success);
    } catch {
      onCopyFailed('aiCopyFailed');
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
    if (event.key !== 'Tab' || !dialog.current) return;
    const items = Array.from(dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const move = (event: KeyboardEvent, current: AiTab) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'build' : event.key === 'End' ? 'paste' : current === 'build' ? 'paste' : 'build';
    setTab(next);
    document.getElementById(`ai-tab-${next}`)?.focus();
  };

  return (
    <div className="crop-backdrop ai-sheet-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="crop-dialog ai-sheet" role="dialog" aria-modal="true" aria-label={t('aiSheetTitle')} tabIndex={-1} ref={dialog} onKeyDown={onKeyDown}>
        <header className="ai-sheet-head">
          <span className="ai-badge" aria-hidden="true"><Icon name="sparkle" /></span>
          <div>
            <h2>{t('aiSheetTitle')}</h2>
            <p className="lede">{t('aiSheetLede')}</p>
          </div>
          <button type="button" className="icon-button" aria-label={t('aiSheetClose')} onClick={onClose}><Icon name="close" /></button>
        </header>
        <div className="ai-sheet-controls">
          <div className="ai-chips" role="group" aria-label={t('aiScope')}>
            {(['quiz', 'add'] as const).map((entry) => (
              <button key={entry} type="button" className={`ai-chip ${scope === entry ? 'active' : ''}`} aria-pressed={scope === entry} onClick={() => setScope(entry)}>
                {t(entry === 'quiz' ? 'aiScopeQuiz' : 'aiScopeAdd')}
              </button>
            ))}
          </div>
          <div className="ai-tabs" role="tablist">
            {(['build', 'paste'] as const).map((entry) => (
              <button key={entry} role="tab" id={`ai-tab-${entry}`} aria-selected={tab === entry} aria-controls={`ai-panel-${entry}`}
                className={`ai-tab ${tab === entry ? 'active' : ''}`} tabIndex={tab === entry ? 0 : -1} onClick={() => setTab(entry)} onKeyDown={(event) => move(event, entry)}>
                {t(entry === 'build' ? 'aiTabBuild' : 'aiTabPaste')}
              </button>
            ))}
          </div>
        </div>
        <p className="small-note ai-scope-note">{scope === 'add' ? t('aiScopeAddNote') : blank ? t('aiScopeQuizBlankNote') : t('aiScopeQuizNote')}</p>
        {tab === 'build' && (
          <section role="tabpanel" id="ai-panel-build" aria-labelledby="ai-tab-build">
            <PromptBuilder locale={locale} t={t} scope={scope} target={target} onCopy={(text) => void copy(text, 'aiPromptCopied')} onNext={() => setTab('paste')} />
          </section>
        )}
        {tab === 'paste' && (
          <PasteStep locale={locale} t={t} scope={scope} onApply={(generated) => onApply(scope, generated)} onCopy={(text, success) => void copy(text, success)}
            onClipboardFailed={() => onCopyFailed('aiClipboardFailed')} onBack={() => setTab('build')} />
        )}
      </div>
    </div>
  );
}
