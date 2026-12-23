import { useEffect, useRef, useState } from 'react';
import type { TranslationKey } from '../i18n';
import { Icon } from '../ui/Icon';
import { InfoTip } from '../ui/InfoTip';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const COPIED_MS = 2000;

/** The link that turns a second phone into the judge's screen, offered in the lobby when the quiz has answers to judge. */
export function JudgeInvite({ url, t }: { url: string; t: Translate }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  // A browser without clipboard access leaves the link selected, ready to be copied by hand.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch { field.current?.select(); }
  };
  return (
    <div className="judge-invite">
      <div className="judge-invite-title"><h3>{t('judgeLinkTitle')}</h3><InfoTip text={t('judgeLinkHint')} /></div>
      <div className="judge-invite-link">
        <input ref={field} className="link-field" readOnly aria-label={t('judgeLinkTitle')} value={url} onFocus={(event) => event.target.select()} />
        <button type="button" className="button button-quiet" onClick={() => void copy()}><Icon name={copied ? 'check' : 'copy'} /> {t(copied ? 'copied' : 'judgeCopyLink')}</button>
      </div>
    </div>
  );
}
