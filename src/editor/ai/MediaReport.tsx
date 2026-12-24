import { useEffect, useMemo, useState } from 'react';
import type { Quiz } from '../../domain';
import type { TranslationKey } from '../../i18n';
import { checkMediaLinks, isBroken, mediaFixRequest, mediaLinks, type MediaLink, type MediaResult } from '../../ai/checkMedia';
import { docsUrl } from '../../ai/quizFormat';
import { Icon } from '../../ui/Icon';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const KIND_LABELS: Record<MediaLink['kind'], TranslationKey> = { youtube: 'aiMediaVideo', file: 'aiMediaRecording', image: 'aiMediaPicture' };

/** What became of the links in a pasted quiz: the titles of the videos found, and what does not work. */
export function MediaReport({ quizzes, t, onCopy }: { quizzes: Quiz[]; t: Translate; onCopy: (text: string, success: TranslationKey) => void }) {
  const links = useMemo(() => mediaLinks(quizzes), [quizzes]);
  const [checked, setChecked] = useState<{ links: MediaLink[]; results: Record<string, MediaResult> }>({ links, results: {} });
  const results = checked.links === links ? checked.results : {};
  useEffect(() => {
    let cancelled = false;
    setChecked({ links, results: {} });
    void checkMediaLinks(links, (key, result) => setChecked((current) => ({ links, results: { ...current.results, [key]: result } })), () => cancelled);
    return () => { cancelled = true; };
  }, [links]);
  if (!links.length) return null;

  const done = Object.keys(results).length;
  const broken = links.flatMap((link) => isBroken(results[link.key]) ? [{ ...link, state: results[link.key].state }] : []);
  const unknown = links.filter((link) => results[link.key]?.state === 'unknown').length;
  const summary = done < links.length ? t('aiMediaChecking', { done, total: links.length })
    : broken.length ? t('aiMediaBroken', { count: broken.length, total: links.length })
      : unknown ? t('aiMediaUnchecked', { count: unknown, total: links.length })
        : t('aiMediaAllWork', { count: links.length });
  // Videos are listed by their real title, so the author can tell a wrong song; other links only when they fail.
  const listed = links.filter((link) => isBroken(results[link.key]) || results[link.key]?.title);

  return (
    <div className={`ai-media ${broken.length ? 'ai-media-bad' : ''}`}>
      <p className="ai-media-summary" role="status">{summary}</p>
      {listed.length > 0 && <ul>
        {listed.map((link) => {
          const result = results[link.key];
          const bad = isBroken(result);
          return (
            <li key={link.key} className={bad ? 'ai-media-item-bad' : ''}>
              <Icon name={bad ? 'close' : 'check'} />
              <span><strong>{t('aiProblemQuestion', { number: link.question })}</strong>{' '}
                {bad ? `${t(KIND_LABELS[link.kind])}: ${t(result.state === 'blocked' ? 'aiMediaBlocked' : 'aiMediaMissing')}` : result.title}</span>
            </li>
          );
        })}
      </ul>}
      {links.some((link) => link.kind === 'youtube') && <small>{t('aiMediaListen')}</small>}
      {broken.length > 0 && (
        <div className="button-row">
          <button type="button" className="button button-primary" onClick={() => onCopy(mediaFixRequest(broken, docsUrl()), 'aiFixCopied')}><Icon name="contentCopy" /> {t('aiCopyFix')}</button>
        </div>
      )}
    </div>
  );
}
