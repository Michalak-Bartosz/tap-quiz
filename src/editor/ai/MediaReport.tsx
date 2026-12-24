import type { TranslationKey } from '../../i18n';
import { isBroken, mediaFixRequest, type MediaLink, type MediaResult } from '../../ai/checkMedia';
import { docsUrl } from '../../ai/quizFormat';
import { Icon } from '../../ui/Icon';
import type { MediaCheck } from './useMediaCheck';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const KIND_LABELS: Record<MediaLink['kind'], TranslationKey> = { youtube: 'aiMediaVideo', file: 'aiMediaRecording', image: 'aiMediaPicture' };
const PROBLEMS: Record<Exclude<MediaResult['state'], 'ok'>, TranslationKey> = { missing: 'aiMediaMissing', blocked: 'aiMediaBlocked', unknown: 'aiMediaUnknown' };

/** What became of the links in a pasted quiz: what does not work, then the titles of the videos found. */
export function MediaReport({ check: { links, results, silent }, t, onCopy }: { check: MediaCheck; t: Translate; onCopy: (text: string, success: TranslationKey) => void }) {
  if (!links.length && !silent.length) return null;

  const done = Object.keys(results).length;
  const broken = links.flatMap((link) => isBroken(results[link.key]) ? [{ ...link, state: results[link.key].state }] : []);
  const unchecked = links.filter((link) => results[link.key]?.state === 'unknown');
  const summary = done < links.length ? t('aiMediaChecking', { done, total: links.length })
    : broken.length ? t('aiMediaBroken', { count: broken.length, total: links.length })
      : unchecked.length ? t('aiMediaUnchecked', { count: unchecked.length, total: links.length })
        : t('aiMediaAllWork', { count: links.length });
  // What needs attention comes first; videos that work are listed by their real title, so a wrong song is seen.
  const listed = [...links.filter((link) => isBroken(results[link.key])), ...unchecked, ...links.filter((link) => results[link.key]?.title)];

  return (
    <div className={`ai-media ${broken.length || silent.length ? 'ai-media-bad' : ''}`}>
      {silent.length > 0 && <p className="ai-media-summary" role="status">{t('aiMediaSilent', { count: silent.length })} {silent.map((item) => item.question).join(', ')}</p>}
      {links.length > 0 && <p className="ai-media-summary" role="status">{summary}</p>}
      {listed.length > 0 && <ul>
        {listed.map((link) => {
          const { state, title } = results[link.key];
          return (
            <li key={link.key} className={`ai-media-item-${state}`}>
              <Icon name={state === 'ok' ? 'check' : state === 'unknown' ? 'info' : 'close'} />
              <span><strong>{t('aiProblemQuestion', { number: link.question })}</strong>{' '}
                {state === 'ok' ? title : `${t(KIND_LABELS[link.kind])}: ${t(PROBLEMS[state])}`}</span>
            </li>
          );
        })}
      </ul>}
      {links.some((link) => link.kind === 'youtube') && <small>{t('aiMediaListen')}</small>}
      {(broken.length > 0 || silent.length > 0) && (
        <div className="button-row">
          <button type="button" className="button button-primary" onClick={() => onCopy(mediaFixRequest(broken, silent, docsUrl()), 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
        </div>
      )}
    </div>
  );
}
