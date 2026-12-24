import { useEffect, useMemo, useState } from 'react';
import { linkKey, type BrokenReason, type MediaLink } from '../../ai/mediaLinks';
import { checkYouTube } from '../../media/youtubeCheck';
import { loadsAsClip, loadsAsImage } from '../linkProbe';

/** `unknown`: nothing could be found out (no network, a slow server), so nothing is claimed. */
export type LinkVerdict = { state: 'ok'; title?: string } | { state: 'broken'; reason: BrokenReason } | { state: 'unknown' };

const PARALLEL = 4;
const TIMEOUT_MS = 8000;

async function check(link: MediaLink, signal: AbortSignal): Promise<LinkVerdict> {
  if (link.kind === 'youtube') {
    // AbortSignal.any is missing on older phones, so the time limit and leaving the screen share one controller.
    const request = new AbortController();
    const stop = () => request.abort();
    const timer = window.setTimeout(stop, TIMEOUT_MS);
    signal.addEventListener('abort', stop, { once: true });
    const video = await checkYouTube(link.target, request.signal);
    window.clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    if (!video) return { state: 'unknown' };
    return video.state === 'ok' ? video : { state: 'broken', reason: video.state };
  }
  const loads = await (link.kind === 'image' ? loadsAsImage(link.target) : loadsAsClip(link.target));
  if (loads === undefined || !navigator.onLine) return { state: 'unknown' };
  return loads ? { state: 'ok' } : { state: 'broken', reason: 'unloadable' };
}

/** Checks each different link once, a few at a time; a link keeps its verdict while the pasted text is edited. */
export function useLinkCheck(links: readonly MediaLink[]): ReadonlyMap<string, LinkVerdict> {
  const [verdicts, setVerdicts] = useState<ReadonlyMap<string, LinkVerdict>>(() => new Map());
  const unique = useMemo(() => [...new Map(links.map((link) => [linkKey(link), link])).values()], [links]);
  const wanted = unique.map(linkKey).join('\n');

  useEffect(() => {
    const controller = new AbortController();
    const queue = unique.filter((link) => !verdicts.has(linkKey(link)));
    const worker = async () => {
      for (let link = queue.shift(); link && !controller.signal.aborted; link = queue.shift()) {
        const verdict = await check(link, controller.signal);
        if (controller.signal.aborted) return;
        const key = linkKey(link);
        setVerdicts((current) => new Map(current).set(key, verdict));
      }
    };
    for (let index = 0; index < PARALLEL; index += 1) void worker();
    return () => controller.abort();
    // The verdicts are read once per set of links; adding one must not start the others again.
  }, [wanted]);

  return verdicts;
}
