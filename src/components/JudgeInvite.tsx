import type { TranslationKey } from '../i18n';
import { Icon } from '../ui/Icon';
import { InfoTip } from '../ui/InfoTip';
import { useCopyLink } from '../ui/useCopyLink';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** The link that turns a second phone into the judge's screen, offered in the lobby when the quiz has answers to judge. */
export function JudgeInvite({ url, t }: { url: string; t: Translate }) {
  const { field, copied, copy } = useCopyLink(url);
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
