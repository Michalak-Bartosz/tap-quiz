import { useEffect, useMemo, useState } from 'react';
import type { Quiz } from '../../domain';
import { checkMediaLinks, mediaLinks, silentQuestions, type MediaLink, type MediaResult } from '../../ai/checkMedia';

export type MediaCheck = { links: MediaLink[]; results: Record<string, MediaResult>; silent: ReturnType<typeof silentQuestions> };

/** Tries every link of the pasted quizzes and fills the results in as they arrive. */
export function useMediaCheck(quizzes: Quiz[] | undefined): MediaCheck {
  const links = useMemo(() => mediaLinks(quizzes ?? []), [quizzes]);
  const silent = useMemo(() => silentQuestions(quizzes ?? []), [quizzes]);
  const [checked, setChecked] = useState<Pick<MediaCheck, 'links' | 'results'>>({ links, results: {} });
  useEffect(() => {
    let cancelled = false;
    setChecked({ links, results: {} });
    void checkMediaLinks(links, (key, result) => setChecked((current) => ({ links, results: { ...current.results, [key]: result } })), () => cancelled);
    return () => { cancelled = true; };
  }, [links]);
  return { links, silent, results: checked.links === links ? checked.results : {} };
}
