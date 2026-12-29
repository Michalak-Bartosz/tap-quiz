/** What a drop or a paste brings, sorted into the places of a question it can fill. Pure, so it is unit tested. */
import { imageMimeType } from '../media/imageFile';
import { normalizedMimeType } from '../media/media';
import { normalizeYouTubeVideoId } from '../domain';
import { readLink } from './linkService';

export type Incoming = { files: File[]; html: string; uriList: string; text: string };

export type Intake =
  | { kind: 'imageFile'; file: File }
  | { kind: 'clipFile'; file: File }
  | { kind: 'link'; url: string };

/** `false` means there were files or text, but nothing a question can show. */
export type IntakeResult = Intake[] | false;

/** A YouTube address, not merely an 11 letter word such as "information". */
const isYouTubeLink = (value: string): boolean => /[./]/.test(value) && normalizeYouTubeVideoId(value) !== null;

/** The single address in a piece of text, or '' when the text is anything else. */
export function linkIn(text: string): string {
  const value = text.trim();
  if (!value || /\s/.test(value)) return '';
  if (/^(https?:\/\/|data:(image|audio|video)\/)/i.test(value)) return value;
  // An address of a known service is often copied without its `https://`.
  const known = isYouTubeLink(value) || (/^[\w-]+(\.[\w-]+)+\/\S/.test(value) && readLink(value).service !== 'file');
  return known ? `https://${value}` : '';
}

const firstImageSource = (html: string): string => {
  const source = /<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(html);
  return (source?.[1] ?? source?.[2] ?? '').replace(/&amp;/g, '&');
};

/** At most one picture and one clip are taken: a question has one place for each. */
export function readIncoming({ files, html, uriList, text }: Incoming): IntakeResult {
  const image = files.find((file) => imageMimeType(file));
  const clip = files.find((file) => !imageMimeType(file) && normalizedMimeType(file));
  if (image || clip) {
    return [...(image ? [{ kind: 'imageFile' as const, file: image }] : []), ...(clip ? [{ kind: 'clipFile' as const, file: clip }] : [])];
  }
  const address = linkIn(uriList.split(/\r?\n/).find((line) => line && !line.startsWith('#')) ?? '') || linkIn(text);
  // A picture dragged from a page names its own file in the HTML, while the address may be the page it links to.
  const picture = linkIn(firstImageSource(html));
  const url = picture && !isYouTubeLink(address) ? picture : address;
  if (url) return [{ kind: 'link', url }];
  return files.length || text.trim() ? false : [];
}

export type LinkKind = 'youtube' | 'image' | 'clip' | 'unknown';

/** A first guess from the address alone; the browser still has to load it (a wiki page may end in ".jpg"). */
export function linkKind(url: string): LinkKind {
  if (/^data:image\//i.test(url)) return 'image';
  if (/^data:(audio|video)\//i.test(url)) return 'clip';
  if (isYouTubeLink(url)) return 'youtube';
  const path = url.split(/[?#]/)[0];
  if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(path)) return 'image';
  if (/\.(mp3|mpeg|ogg|oga|ogv|wav|webm|mp4|m4v|m4a|aac|flac|mov)$/i.test(path)) return 'clip';
  return 'unknown';
}

/** The moment a YouTube link points at (`?t=43`, `t=1m30s`, `start=43`), in seconds. */
export function youtubeStartSeconds(link: string): number | undefined {
  const found = /[?&#](?:t|start|time_continue)=([0-9hms]+)(?:&|#|$)/i.exec(link.trim());
  const parts = found && /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(found[1]);
  if (!parts) return undefined;
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
}
