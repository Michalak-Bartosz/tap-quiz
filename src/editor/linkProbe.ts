/** Asks the browser what a link really holds, and copies linked pictures into the quiz where the site allows it. */
import { imageFileToDataUrl } from '../media/imageFile';
import { linkKind } from './mediaIntake';
import { jamendoStream, type LinkService } from './linkService';
import { findWikimediaFile, type WikimediaFile } from './wikimedia';
import { checkTrack } from '../media/soundcloud';

const PROBE_MS = 8000;
const LINKED_IMAGE_LIMIT_BYTES = 15 * 1024 * 1024;

export function loadsAsImage(url: string): Promise<boolean | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = window.setTimeout(() => resolve(undefined), PROBE_MS);
    image.onload = () => { window.clearTimeout(timer); resolve(true); };
    image.onerror = () => { window.clearTimeout(timer); resolve(false); };
    image.src = url;
  });
}

export function loadsAsClip(url: string): Promise<boolean | undefined> {
  return new Promise((resolve) => {
    const media = document.createElement('video');
    const done = (result: boolean | undefined) => {
      window.clearTimeout(timer);
      media.onloadedmetadata = media.onerror = null;
      media.removeAttribute('src');
      media.load();
      resolve(result);
    };
    const timer = window.setTimeout(() => done(undefined), PROBE_MS);
    media.preload = 'metadata';
    media.onloadedmetadata = () => done(true);
    media.onerror = () => done(false);
    media.src = url;
  });
}

/** `null`: neither a picture nor a recording. A server too slow to tell gets the benefit of the address's ending. */
async function probeLink(url: string, guess: 'image' | 'clip' | 'unknown'): Promise<'image' | 'clip' | null> {
  // Offline nothing can be tried, and a failed load says nothing about the link: its ending is all there is to go by.
  if (!navigator.onLine) return guess === 'clip' || guess === 'image' ? guess : null;
  const order = guess === 'clip' ? ['clip', 'image'] as const : ['image', 'clip'] as const;
  for (const kind of order) {
    const loads = await (kind === 'image' ? loadsAsImage(url) : loadsAsClip(url));
    if (loads || (loads === undefined && guess === kind)) return kind;
  }
  return null;
}

export type ResolvedLink = WikimediaFile | { kind: 'soundcloud'; url: string } | 'missing' | 'blocked' | 'noAnswer' | null;

/**
 * What a link puts into a question: the address that shows or plays it, and as what. A page of Wikimedia or Jamendo stands
 * for its file. `missing`: the service has no such file; `noAnswer`: SoundCloud could not be asked; `null`: neither a picture
 * nor a recording, or nobody to ask.
 */
export async function resolveLink(url: string, link: LinkService): Promise<ResolvedLink> {
  if (link.service === 'jamendo') {
    const stream = jamendoStream(link.trackId);
    if (!navigator.onLine) return { kind: 'clip', url: stream };
    return await loadsAsClip(stream) === false ? 'missing' : { kind: 'clip', url: stream };
  }
  if (link.service === 'soundcloud') {
    const check = navigator.onLine ? await checkTrack(link.url) : { state: 'unknown' as const };
    if (check.state === 'missing' || check.state === 'blocked') return check.state;
    if (check.state === 'notTrack') return null;
    // A short link says nothing by itself, so the track behind it is kept; a full one stays readable.
    const short = new URL(link.url).host === 'on.soundcloud.com';
    if (check.state === 'ok') return { kind: 'soundcloud', url: short ? check.track : link.url };
    if (navigator.onLine) return 'noAnswer';
    return short ? null : { kind: 'soundcloud', url: link.url };
  }
  if (link.service === 'wikimedia') {
    const found = navigator.onLine ? await findWikimediaFile(link.host, link.title) : null;
    if (found) return found;
    // The wiki's own redirect to the file; it plays and shows, only the picture cannot be copied into the quiz.
    const redirect = `https://${link.host}/wiki/Special:FilePath/${encodeURIComponent(link.title.slice(link.title.indexOf(':') + 1))}`;
    const kind = await probeLink(redirect, linkKind(redirect) === 'image' ? 'image' : 'clip');
    return kind && { kind, url: redirect };
  }
  const guess = linkKind(url);
  const kind = await probeLink(url, guess === 'youtube' ? 'unknown' : guess);
  return kind && { kind, url };
}

/** The linked picture as a Data URL, or `null` when the site does not let it be read or it cannot be embedded. */
export async function embedImage(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(PROBE_MS) });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/') || blob.size > LINKED_IMAGE_LIMIT_BYTES) return null;
    return await imageFileToDataUrl(new File([blob], 'linked', { type: blob.type }));
  } catch {
    return null;
  }
}
