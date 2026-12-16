import type { TranslationKey } from '../i18n';
import type { AppModel } from '../app/useAppModel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { PromptBuilder } from './ai/PromptBuilder';
import { PasteStep } from './ai/PasteStep';

export function AiQuizScreen({ app }: { app: AppModel }) {
  const { aiTab, setAiTab, importQuizText, locale, setNotice, setScreen, t } = app;
  const copy = async (text: string, success: TranslationKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(t(success), 'success');
    } catch {
      setNotice(t('aiCopyFailed'), 'error');
    }
  };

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
        <section className="ai-panel-build" role="tabpanel" id="ai-panel-build" aria-labelledby="ai-tab-build">
          <PromptBuilder locale={locale} t={t} onCopy={(text) => void copy(text, 'aiPromptCopied')} onNext={() => setAiTab('paste')} />
        </section>
      )}
      {aiTab === 'paste' && (
        <PasteStep locale={locale} t={t} importQuizText={importQuizText} onCopy={(text, success) => void copy(text, success)}
          onClipboardFailed={() => setNotice(t('aiClipboardFailed'), 'error')} onLibrary={() => setScreen('library')} onBack={() => setAiTab('build')} />
      )}
    </main>
  );
}
