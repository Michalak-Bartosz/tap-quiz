import type { TranslationKey } from '../../i18n';
import { isBroken, mediaFixRequest, serviceOf, type MediaLink, type MediaResult } from '../../ai/checkMedia';
import { docsUrl } from '../../ai/quizFormat';
import { Icon } from '../../ui/Icon';
import type { MediaCheck } from './useMediaCheck';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const KIND_LABELS: Record<MediaLink['kind'], TranslationKey> = { youtube: 'aiMediaVideo', soundcloud: 'aiMediaRecording', file: 'aiMediaRecording', image: 'aiMediaPicture' };
const PROBLEMS: Record<Exclude<MediaResult['state'], 'ok'>, TranslationKey> = { missing: 'aiMediaMissing', blocked: 'aiMediaBlocked', unknown: 'aiMediaUnknown' };

/** What the assistant is asked about the links that do not work and the clips that are not there; '' when all is well. */
export function mediaFix({ links, results, silent }: MediaCheck): string {
  const broken = links.flatMap((link) => isBroken(results[link.key]) ? [{ ...link, state: results[link.key].state }] : []);
  return broken.length || silent.length ? mediaFixRequest(broken, silent, docsUrl()) : '';
}

/**
 * What became of the links in a pasted quiz: what does not work, then the titles of the videos found. Without `onCopy`
 * the request for working links travels with another one.
 */
export function MediaReport({ check, t, onCopy }: { check: MediaCheck; t: Translate; onCopy?: (text: string, success: TranslationKey) => void }) {
  const { links, results, silent } = check;
  if (!links.length && !silent.length) return null;

  const done = Object.keys(results).length;
  const broken = links.filter((link) => isBroken(results[link.key]));
  const unchecked = links.filter((link) => results[link.key]?.state === 'unknown');
  const summary = done < links.length ? t('aiMediaChecking', { done, total: links.length })
    : broken.length ? t('aiMediaBroken', { count: broken.length, total: links.length })
      : unchecked.length ? t('aiMediaUnchecked', { count: unchecked.length, total: links.length })
        : t('aiMediaAllWork', { count: links.length });
  // What needs attention comes first; videos and tracks that work are listed by their real title, so a wrong song is seen.
  const listed = [...broken, ...unchecked, ...links.filter((link) => results[link.key]?.title)];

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
                {state === 'ok' ? title : `${t(KIND_LABELS[link.kind])}: ${t(PROBLEMS[state], { service: serviceOf(link.kind) })}`}</span>
            </li>
          );
        })}
      </ul>}
      {links.some((link) => link.kind === 'youtube' || link.kind === 'soundcloud') && <small>{t('aiMediaListen')}</small>}
      {onCopy && (broken.length > 0 || silent.length > 0) && (
        <div className="button-row">
          <button type="button" className="button button-primary" onClick={() => onCopy(mediaFix(check), 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
        </div>
      )}
    </div>
  );
}
