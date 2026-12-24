import { useEffect, useMemo, useState } from 'react';
import type { Quiz } from '../../domain';
import { checkMediaLinks, mediaLinks, numberInReply, silentQuestions, type MediaLink, type MediaResult } from '../../ai/checkMedia';

export type MediaCheck = { links: MediaLink[]; results: Record<string, MediaResult>; silent: ReturnType<typeof silentQuestions> };

const NONE: readonly number[] = [];

/**
 * Tries every link of the pasted quizzes and fills the results in as they arrive. `dropped`: the questions of the reply
 * that are not in `quizzes`, so that the others keep the numbers the person sees in the reply.
 */
export function useMediaCheck(quizzes: Quiz[] | undefined, dropped: readonly number[] = NONE): MediaCheck {
  const links = useMemo(() => mediaLinks(quizzes ?? []).map((link) => ({ ...link, question: numberInReply(link.question, dropped) })), [quizzes, dropped]);
  const silent = useMemo(() => silentQuestions(quizzes ?? []).map((item) => ({ ...item, question: numberInReply(item.question, dropped) })), [quizzes, dropped]);
  const [checked, setChecked] = useState<Pick<MediaCheck, 'links' | 'results'>>({ links, results: {} });
  useEffect(() => {
    let cancelled = false;
    setChecked({ links, results: {} });
    void checkMediaLinks(links, (key, result) => setChecked((current) => ({ links, results: { ...current.results, [key]: result } })), () => cancelled);
    return () => { cancelled = true; };
  }, [links]);
  return { links, silent, results: checked.links === links ? checked.results : {} };
}
