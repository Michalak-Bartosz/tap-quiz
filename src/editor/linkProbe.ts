/** Asks the browser what a link really holds, and copies linked pictures into the quiz where the site allows it. */
import { imageFileToDataUrl } from '../media/imageFile';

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
export async function probeLink(url: string, guess: 'image' | 'clip' | 'unknown'): Promise<'image' | 'clip' | null> {
  // Offline nothing can be tried, and a failed load says nothing about the link: its ending is all there is to go by.
  if (!navigator.onLine) return guess === 'clip' || guess === 'image' ? guess : null;
  const order = guess === 'clip' ? ['clip', 'image'] as const : ['image', 'clip'] as const;
  for (const kind of order) {
    const loads = await (kind === 'image' ? loadsAsImage(url) : loadsAsClip(url));
    if (loads || (loads === undefined && guess === kind)) return kind;
  }
  return null;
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
