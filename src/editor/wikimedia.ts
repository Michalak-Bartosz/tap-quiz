/** Asks a Wikimedia wiki where the file of a file page is, and picks the copy that plays everywhere. */

const ASK_MS = 8000;
/** Wide enough for a TV, and a size Wikimedia serves. */
const PICTURE_WIDTH = 1280;
/** A film beyond this only loads longer on the Host screen. */
const FILM_HEIGHT = 720;

export type WikimediaFile = { kind: 'image' | 'clip'; url: string };

type Derivative = { src: string; type: string; height?: number };
type VideoInfo = { url: string; thumburl?: string; mime: string; derivatives?: Derivative[] };

/** The API marks its addresses with campaign parameters that would end up in the quiz. */
function clean(address: string): string {
  const url = new URL(address, 'https://upload.wikimedia.org');
  for (const name of [...url.searchParams.keys()]) if (name.startsWith('utm_')) url.searchParams.delete(name);
  return url.href;
}

export function wikimediaFile({ url, thumburl, mime, derivatives = [] }: VideoInfo): WikimediaFile {
  // A scaled GIF can lose its movement.
  if (mime.startsWith('image/')) return { kind: 'image', url: clean(mime === 'image/gif' ? url : thumburl ?? url) };
  const films = derivatives.filter((copy) => copy.type.startsWith('video/webm') && copy.height);
  if (films.length || mime.startsWith('video/')) {
    const fitting = films.filter((copy) => copy.height! <= FILM_HEIGHT).sort((a, b) => b.height! - a.height!)[0];
    return { kind: 'clip', url: clean(fitting?.src ?? url) };
  }
  // Safari plays MP3 everywhere, Ogg only in newer versions, and MIDI nowhere.
  return { kind: 'clip', url: clean(derivatives.find((copy) => copy.type.startsWith('audio/mpeg'))?.src ?? url) };
}

/** `missing`: the wiki has no such file. `null`: it could not be asked (offline, too many requests). */
export async function findWikimediaFile(host: string, title: string): Promise<WikimediaFile | 'missing' | null> {
  const query = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    prop: 'videoinfo', viprop: 'url|mime|derivatives', viurlwidth: String(PICTURE_WIDTH), titles: title,
  });
  try {
    const response = await fetch(`https://${host}/w/api.php?${query}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ASK_MS) });
    if (!response.ok) return null;
    const body = await response.json() as { query?: { pages?: Array<{ videoinfo?: VideoInfo[] }> } };
    const page = body.query?.pages?.[0];
    if (!page) return null;
    return page.videoinfo?.[0] ? wikimediaFile(page.videoinfo[0]) : 'missing';
  } catch {
    return null;
  }
}
