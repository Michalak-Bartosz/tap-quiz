/**
 * Since December 2026 YouTube sends some browser sessions only the first minute of a video and then reports error 5, so a clip
 * from 1:30 never starts. The verdict sticks to the embed's anonymous session: a player with other storage (no cookies, or
 * the privacy-enhanced domain) often gets the whole video, so a cut clip is tried again in one of those.
 */
import type { YouTubePlayerInstance, YouTubePlayerOptions, YouTubeApi } from './youtubeApi';

export const YOUTUBE_STREAM_ERROR = 5;
/** The part of a video YouTube still sends to a session it cuts, less a little. */
export const YOUTUBE_SERVED_SEC = 58;

const PRIVACY_HOST = 'https://www.youtube-nocookie.com';
type Session = { host?: string; credentialless?: boolean };
// A cut session takes up to 20 s to say so, so the list is short: the usual embed, then the ones that have been seen to help.
const WITH_CREDENTIALLESS: Session[] = [{}, { credentialless: true }, { host: PRIVACY_HOST, credentialless: true }];
/** Without `<iframe credentialless>` (Firefox, Safari) only the two domains tell sessions apart. */
const PLAIN: Session[] = [{}, { host: PRIVACY_HOST }];

const sessions = () => ('credentialless' in HTMLIFrameElement.prototype ? WITH_CREDENTIALLESS : PLAIN);

/** The session clips start in: the latest one that was not cut, kept for the next questions. */
let current = 0;

export const sessionCount = () => sessions().length;

export function nextSession(): void {
  current = (current + 1) % sessions().length;
}

/** A clip's player in the current session, in the element `slot`. */
export function createSessionPlayer(api: YouTubeApi, slot: HTMLElement, options: YouTubePlayerOptions): YouTubePlayerInstance {
  const session = sessions()[current % sessions().length];
  if (!session.credentialless) return new api.Player(slot, session.host ? { ...options, host: session.host } : options);
  // The attribute has to be there before the frame loads, so the frame is ours and the API only takes it over.
  const frame = document.createElement('iframe');
  frame.setAttribute('credentialless', '');
  frame.allow = 'autoplay; encrypted-media';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.title = 'YouTube';
  const query = new URLSearchParams(Object.entries({ ...options.playerVars, enablejsapi: 1, origin: window.location.origin }).map(([key, value]) => [key, String(value)]));
  frame.src = `${session.host ?? 'https://www.youtube.com'}/embed/${encodeURIComponent(options.videoId)}?${query}`;
  slot.replaceChildren(frame);
  return new api.Player(frame, options);
}
