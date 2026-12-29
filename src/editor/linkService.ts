/** Which service a link leads to, read from the address alone. Pure, so it is unit tested. */
import { normalizeYouTubeVideoId } from '../domain';

export type LinkService =
  | { service: 'youtube' }
  /** A file's page on Wikimedia Commons or Wikipedia; `title` is the page name, e.g. `File:Bell.ogg`. */
  | { service: 'wikimedia'; host: string; title: string }
  | { service: 'jamendo'; trackId: string }
  /** A SoundCloud track, or a short link that may lead to one; `url` carries no tracking parameters. */
  | { service: 'soundcloud'; url: string }
  /** A service whose links are pages that cannot be played here. */
  | { service: 'unsupported'; name: string }
  /** A supported service, but not the page of one video, track or file. */
  | { service: 'wrongPage'; page: 'youtube' | 'jamendo' | 'wikimedia' | 'soundcloud' }
  /** Any other address: the browser finds out what it holds. */
  | { service: 'file' };

/** A link that points straight at a picture or a recording. */
const MEDIA_FILE = /\.(png|jpe?g|gif|webp|avif|svg|bmp|mp3|mpeg|ogg|oga|ogv|wav|webm|mp4|m4v|m4a|aac|flac|mov|mid)$/i;

const UNSUPPORTED: ReadonlyArray<[host: RegExp, name: string, path?: RegExp]> = [
  [/(^|\.)(spotify\.com|spotify\.link)$/, 'Spotify'],
  [/^music\.apple\.com$/, 'Apple Music'],
  [/(^|\.)(deezer\.com|deezer\.page\.link)$/, 'Deezer'],
  [/(^|\.)tidal\.com$/, 'TIDAL'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'],
  [/(^|\.)vimeo\.com$/, 'Vimeo'],
  [/^(www\.)?(x|twitter)\.com$/, 'X'],
  [/^drive\.google\.com$/, 'Google Drive', /^\/(file|drive|open)/],
];

const YOUTUBE_HOST = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/;
const SOUNDCLOUD_HOST = /^((www|m|on)\.)?soundcloud\.com$|^api\.soundcloud\.com$/;
const WIKI_HOST = /(^|\.)(wikimedia|wikipedia)\.org$/;
const JAMENDO_HOST = /^(www\.)?jamendo\.com$/;
const JAMENDO_STREAM_HOST = 'prod-1.storage.jamendo.com';

const decoded = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

function parse(link: string): URL | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(link) ? link : `https://${link}`);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** The page name of a file behind a wiki address, in whatever language the wiki names its file pages. */
function wikiTitle(url: URL): string | null {
  const path = decoded(url.pathname);
  // The picture viewer of an article keeps the file after `#/media/`.
  const viewed = /^#\/media\/(.+)$/.exec(decoded(url.hash))?.[1];
  const named = viewed ?? (path === '/w/index.php' ? url.searchParams.get('title') : /^\/wiki\/(.+)$/.exec(path)?.[1]);
  if (!named) return null;
  const direct = /^Special:(?:FilePath|Redirect\/file)\/(.+)$/i.exec(named)?.[1];
  if (direct) return `File:${direct}`;
  return /^[^:/]+:.+$/.test(named) && MEDIA_FILE.test(named) ? named : null;
}

const jamendoTrack = (url: URL): string | null => {
  if (url.hostname === JAMENDO_STREAM_HOST) return url.searchParams.get('trackid');
  return JAMENDO_HOST.test(url.hostname) ? /^\/(?:[a-z]{2}\/)?track\/(\d+)/.exec(url.pathname)?.[1] ?? null : null;
};

/** The link of one track, a private one with its key included, or a short link; `null` for a profile or a playlist. */
function soundCloudTrack(url: URL): string | null {
  const parts = url.pathname.split('/').filter(Boolean);
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const one = host === 'on.soundcloud.com' ? parts.length === 1
    : host === 'api.soundcloud.com' ? parts.length === 2 && parts[0] === 'tracks'
      : parts.length === 2 ? parts[1] !== 'sets' : parts.length === 3 && parts[1] !== 'sets' && parts[2].startsWith('s-');
  return one ? `https://${host}/${parts.join('/')}` : null;
}

export function readLink(link: string): LinkService {
  const value = link.trim();
  if (normalizeYouTubeVideoId(value) && /[./]/.test(value)) return { service: 'youtube' };
  const url = parse(value);
  if (!url) return { service: 'file' };
  const host = url.hostname.toLowerCase();
  // A video would have been recognised above.
  if (YOUTUBE_HOST.test(host)) return { service: 'wrongPage', page: 'youtube' };
  const trackId = jamendoTrack(url);
  if (trackId) return { service: 'jamendo', trackId };
  if (JAMENDO_HOST.test(host)) return { service: 'wrongPage', page: 'jamendo' };
  if (WIKI_HOST.test(host) && host !== 'upload.wikimedia.org') {
    const title = wikiTitle(url);
    if (title) return { service: 'wikimedia', host, title };
    return MEDIA_FILE.test(url.pathname) ? { service: 'file' } : { service: 'wrongPage', page: 'wikimedia' };
  }
  if (SOUNDCLOUD_HOST.test(host) && !MEDIA_FILE.test(url.pathname)) {
    const track = soundCloudTrack(url);
    return track ? { service: 'soundcloud', url: track } : { service: 'wrongPage', page: 'soundcloud' };
  }
  const unsupported = UNSUPPORTED.find(([pattern, , path]) => pattern.test(host) && (!path || path.test(url.pathname)));
  return unsupported && !MEDIA_FILE.test(url.pathname) ? { service: 'unsupported', name: unsupported[1] } : { service: 'file' };
}

/** The address that plays a Jamendo track. It needs no key; Jamendo's own track pages publish it. */
export const jamendoStream = (trackId: string): string => `https://${JAMENDO_STREAM_HOST}/?trackid=${trackId}&format=mp32`;

/** The wiki's own redirect to the file behind one of its file pages; it plays and shows. */
export const wikimediaRedirect = (host: string, title: string): string =>
  `https://${host}/wiki/Special:FilePath/${encodeURIComponent(title.slice(title.indexOf(':') + 1))}`;

/** The wiki and the file's title behind such a redirect; `null` for any other link, and for a redirect with options. */
export function readWikimediaRedirect(link: string): { host: string; title: string } | null {
  const url = parse(link);
  if (!url || url.search || !WIKI_HOST.test(url.hostname)) return null;
  const name = /^\/wiki\/Special:FilePath\/(.+)$/i.exec(decoded(url.pathname))?.[1];
  return name ? { host: url.hostname, title: `File:${name}` } : null;
}

/** The address of the file behind the page of a Jamendo track or of a Wikimedia file; `null` for any other link. */
export function fileBehindPage(link: string): string | null {
  const read = readLink(link);
  // Jamendo's stream and the wiki's own redirect are files already, with their options.
  if (read.service === 'jamendo') return link.includes(JAMENDO_STREAM_HOST) ? null : jamendoStream(read.trackId);
  if (read.service !== 'wikimedia' || /Special:(FilePath|Redirect)/i.test(decoded(link))) return null;
  return wikimediaRedirect(read.host, read.title);
}

export type ClipOrigin = {
  kind: 'youtube' | 'soundcloud' | 'jamendo' | 'wikimedia' | 'data' | 'link';
  /** What tells this clip from another, for the author to read. */
  name: string;
  /** The page it can be seen on. */
  href?: string;
};

/** Where a stored clip address comes from. */
export function clipOrigin(source: 'youtube' | 'soundcloud' | 'url' | 'base64', value: string): ClipOrigin {
  if (source === 'youtube') return { kind: 'youtube', name: `youtu.be/${value}`, href: `https://www.youtube.com/watch?v=${encodeURIComponent(value)}` };
  if (source === 'soundcloud') {
    const track = /^https:\/\/(api\.)?soundcloud\.com\//i.test(value) ? parse(value) : null;
    return track ? { kind: 'soundcloud', name: `${track.host}${decoded(track.pathname)}`, href: track.href } : { kind: 'soundcloud', name: value };
  }
  if (/^data:/i.test(value)) return { kind: 'data', name: value.slice(0, value.indexOf(',') + 1 || 40) };
  const url = /^https?:\/\//i.test(value) ? parse(value) : null;
  if (!url) return { kind: 'link', name: value };
  const trackId = jamendoTrack(url);
  if (trackId) return { kind: 'jamendo', name: `jamendo.com/track/${trackId}`, href: `https://www.jamendo.com/track/${trackId}` };
  const link = readLink(url.href);
  const segments = url.pathname.split('/').filter(Boolean);
  if (url.hostname === 'upload.wikimedia.org' || link.service === 'wikimedia') {
    // A converted copy lives under a folder named after the original file.
    const file = link.service === 'wikimedia' ? link.title.slice(link.title.indexOf(':') + 1)
      : decoded(segments[segments.indexOf('transcoded') >= 0 ? segments.length - 2 : segments.length - 1] ?? '');
    return { kind: 'wikimedia', name: file, href: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}` };
  }
  return { kind: 'link', name: `${url.host}${decoded(url.pathname)}`, href: url.href };
}
