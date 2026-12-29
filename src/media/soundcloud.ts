/**
 * SoundCloud's widget behind the shape of the YouTube player, so one clip player drives both: the same states, the same
 * calls, seconds instead of milliseconds. The widget shows the title and the artist, so it is only ever seen covered.
 */
import type { YouTubeApi, YouTubePlayerInstance, YouTubePlayerOptions } from './youtubeApi';

const WIDGET = 'https://w.soundcloud.com/player/';
const SCRIPT = `${WIDGET}api.js`;
const LOAD_MS = 15_000;
/**
 * The widget's page is over a megabyte, and taking it down throws away what has arrived, so that "Try again" starts over:
 * on a slow line it must be left to finish (about 18 s at 1.5 Mbit/s).
 */
const READY_MS = 45_000;
const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

type Progress = { currentPosition: number };
type Widget = {
  bind: (event: string, listener: (data: Progress) => void) => void;
  play: () => void;
  pause: () => void;
  seekTo: (milliseconds: number) => void;
  setVolume: (volume: number) => void;
  getDuration: (reply: (milliseconds: number) => void) => void;
};
type Factory = ((frame: HTMLIFrameElement) => Widget) & { Events: Record<'READY' | 'PLAY' | 'PLAY_PROGRESS' | 'PAUSE' | 'FINISH' | 'ERROR', string> };

declare global {
  interface Window {
    SC?: { Widget: Factory };
  }
}

/** The address of the widget with everything that names the track switched off, as far as it can be. */
function widgetAddress(track: string): string {
  const off = ['auto_play', 'buying', 'sharing', 'download', 'show_artwork', 'show_playcount', 'show_user', 'show_comments', 'show_teaser', 'visual'];
  return `${WIDGET}?${new URLSearchParams([['url', track], ...off.map((name) => [name, 'false']), ['hide_related', 'true']])}`;
}

function createPlayer(factory: Factory, slot: HTMLElement, { videoId: track, playerVars, events }: YouTubePlayerOptions): YouTubePlayerInstance {
  const frame = document.createElement('iframe');
  frame.allow = 'autoplay; encrypted-media';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.title = 'SoundCloud';
  frame.src = widgetAddress(track);
  slot.replaceWith(frame);
  const widget = factory(frame);
  const start = Number(playerVars.start) || 0;
  let position = start;
  let target = start;
  let duration = 0;
  let volume = 100;
  let muted = false;
  // The widget's PLAY event also comes with a seek that plays nothing, so only a position moving on counts as playing;
  // and it still moves on by a moment after a pause, so a start must have been asked for, here or in the widget.
  let armed = false;
  let running = false;
  let asked = false;
  let cancelled = false;
  let last = Infinity;
  // A widget that has made no sound yet can drop a seek and begin at 0:00 (seen on Android), so such a start is silent until
  // it is where the clip begins.
  let sounded = false;
  let hushed = false;
  const loudness = () => widget.setVolume(muted || hushed ? 0 : volume);
  const state = (data: number) => events.onStateChange({ data });
  const seekTo = (seconds: number) => {
    position = seconds;
    target = seconds;
    last = Infinity;
    widget.seekTo(seconds * 1000);
  };
  let failed = false;
  const fail = () => {
    window.clearTimeout(silent);
    failed = true;
    events.onError({ data: 0 });
  };
  // A widget the network keeps out says nothing at all.
  const silent = window.setTimeout(fail, READY_MS);
  widget.bind(factory.Events.READY, () => {
    // A track that is gone or private reports an error and then says it is ready all the same.
    if (failed) return;
    widget.getDuration((milliseconds) => {
      window.clearTimeout(silent);
      duration = milliseconds / 1000;
      // Said anew, in case the widget remembers a volume from an embed taken down while it was silent.
      loudness();
      if (start) seekTo(start);
      events.onReady();
    });
  });
  widget.bind(factory.Events.PLAY_PROGRESS, ({ currentPosition }) => {
    const moving = currentPosition > last && currentPosition - last < 2000;
    last = currentPosition;
    if (running) position = currentPosition / 1000;
    if (running || !moving) return;
    // A pause asked for while the sound was still on its way was ignored by the widget.
    if (cancelled) {
      cancelled = false;
      widget.pause();
      return;
    }
    if (!armed) return;
    // Should the widget have dropped a seek made before the first sound, it is made again.
    if (currentPosition < (target - 2) * 1000) {
      seekTo(target);
      return;
    }
    running = true;
    sounded = true;
    if (hushed) {
      hushed = false;
      loudness();
    }
    asked = false;
    position = currentPosition / 1000;
    state(STATE.PLAYING);
  });
  const stop = (data: number) => {
    armed = false;
    running = false;
    last = Infinity;
    // A start stopped before any sound has still to reach the clip.
    if (sounded) target = 0;
    state(data);
  };
  widget.bind(factory.Events.PLAY, () => { armed = true; });
  widget.bind(factory.Events.PAUSE, () => stop(STATE.PAUSED));
  widget.bind(factory.Events.FINISH, () => stop(STATE.ENDED));
  widget.bind(factory.Events.ERROR, fail);
  return {
    playVideo: () => {
      armed = true;
      asked = true;
      cancelled = false;
      if (!sounded && target > 0) {
        hushed = true;
        loudness();
      }
      widget.play();
    },
    pauseVideo: () => {
      armed = false;
      cancelled = asked;
      asked = false;
      widget.pause();
    },
    seekTo,
    cueVideoById: (_track, seconds = 0) => seekTo(seconds),
    getCurrentTime: () => position,
    getDuration: () => duration,
    mute: () => { muted = true; loudness(); },
    unMute: () => { muted = false; loudness(); },
    isMuted: () => muted,
    setVolume: (next) => { volume = next; if (!muted) loudness(); },
    getVolume: () => volume,
    setPlaybackRate: () => undefined,
    getAvailablePlaybackRates: () => [1],
    loadModule: () => undefined,
    unloadModule: () => undefined,
    destroy: () => {
      window.clearTimeout(silent);
      frame.replaceWith(slot);
    },
  };
}

const apiOf = (factory: Factory): YouTubeApi => ({
  Player: function Player(slot: HTMLElement, options: YouTubePlayerOptions) { return createPlayer(factory, slot, options); } as unknown as YouTubeApi['Player'],
  PlayerState: STATE,
});

let loading: Promise<YouTubeApi> | undefined;

export function loadSoundCloudApi(): Promise<YouTubeApi> {
  if (window.SC?.Widget) return Promise.resolve(apiOf(window.SC.Widget));
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = undefined;
      script.remove();
      reject(new Error('Could not load the SoundCloud player.'));
    };
    const timeout = window.setTimeout(fail, LOAD_MS);
    script.src = SCRIPT;
    script.onerror = () => { window.clearTimeout(timeout); fail(); };
    script.onload = () => {
      window.clearTimeout(timeout);
      if (window.SC?.Widget) resolve(apiOf(window.SC.Widget));
      else fail();
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Asks SoundCloud's oEmbed endpoint what a link holds. `track` is the address the widget plays for it, `title` what SoundCloud
 * calls it. `unknown` when there is no answer to go by (offline, a blocked request, a server fault).
 */
export type TrackCheck = { state: 'ok'; track: string; title?: string } | { state: 'blocked' | 'missing' | 'notTrack' | 'unknown' };

export async function checkTrack(link: string, signal?: AbortSignal): Promise<TrackCheck> {
  try {
    const response = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(link)}`, { signal });
    if (response.status === 403) return { state: 'blocked' };
    if (response.status === 404) return { state: 'missing' };
    if (!response.ok) return { state: 'unknown' };
    const { html, title } = await response.json() as { html?: string; title?: string };
    const player = /src="([^"]+)"/.exec(html ?? '')?.[1];
    const track = player ? new URL(player.replace(/&amp;/g, '&')).searchParams.get('url') : null;
    if (!track) return { state: 'unknown' };
    // A profile or a playlist has a player too.
    return /\/tracks\/\d+$/.test(track) ? { state: 'ok', track, title } : { state: 'notTrack' };
  } catch {
    return { state: 'unknown' };
  }
}
