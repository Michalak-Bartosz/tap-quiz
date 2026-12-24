import { useMemo } from 'react';
import type { Quiz } from '../../domain';
import type { TranslationKey } from '../../i18n';
import { linkFixRequest, linkKey, mediaLinks, type BrokenReason, type MediaLink } from '../../ai/mediaLinks';
import { Icon } from '../../ui/Icon';
import { useLinkCheck } from './useLinkCheck';
import './link-report.css';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const REASON_KEYS: Record<BrokenReason, TranslationKey> = { missing: 'aiLinkMissing', blocked: 'aiLinkBlocked', unloadable: 'aiLinkUnloadable' };

/**
 * What the links of a pasted quiz lead to. An assistant may make an address up or pick the wrong video, so the
 * ones that do not work are listed with a request for new ones, and the videos that do are named.
 */
export function LinkReport({ quizzes, t, onCopy }: { quizzes: readonly Quiz[]; t: Translate; onCopy: (text: string) => void }) {
  const links = useMemo(() => mediaLinks(quizzes), [quizzes]);
  const verdicts = useLinkCheck(links);
  if (!links.length) return null;

  const pending = links.filter((link) => !verdicts.has(linkKey(link))).length;
  const broken: (MediaLink & { reason: BrokenReason })[] = [];
  const videos: (MediaLink & { title: string })[] = [];
  for (const link of links) {
    const verdict = verdicts.get(linkKey(link));
    if (verdict?.state === 'broken') broken.push({ ...link, reason: verdict.reason });
    if (verdict?.state === 'ok' && verdict.title) videos.push({ ...link, title: verdict.title });
  }
  const allWork = !pending && links.every((link) => verdicts.get(linkKey(link))?.state === 'ok');

  return (
    <div className="ai-links-report">
      <p className="ai-links-status" role="status">
        {pending ? t('aiLinksChecking', { done: links.length - pending, total: links.length }) : allWork ? t('aiLinksAllWork') : broken.length ? t('aiLinksSomeBroken', { count: broken.length }) : t('aiLinksUnchecked')}
      </p>
      {broken.length > 0 && <>
        <ul className="ai-links-broken">
          {broken.map((link) => (
            <li key={`${link.questionId} ${linkKey(link)}`}>
              <Icon name="warning" />
              <span><strong>{t('aiProblemQuestion', { number: link.question })}</strong> {t(REASON_KEYS[link.reason])}<small>{link.text}</small></span>
            </li>
          ))}
        </ul>
        <button type="button" className="button button-quiet" onClick={() => onCopy(linkFixRequest(broken))}><Icon name="contentCopy" /> {t('aiCopyLinkFix')}</button>
      </>}
      {videos.length > 0 && <>
        <p className="ai-links-hint">{t('aiVideosHint')}</p>
        <ul className="ai-links-videos">
          {videos.map((link) => (
            <li key={`${link.questionId} ${linkKey(link)}`}>
              <strong>{t('aiProblemQuestion', { number: link.question })}</strong>
              <a href={`https://www.youtube.com/watch?v=${link.target}`} target="_blank" rel="noopener noreferrer">{link.title}</a>
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
