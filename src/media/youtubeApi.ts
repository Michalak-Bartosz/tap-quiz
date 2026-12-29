/** The YouTube IFrame API: its types, a loader that runs once, and a guarded call into a Player. */
type YouTubePlayerState = { data: number };
export type YouTubePlayerInstance = {
  destroy: () => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  pauseVideo: () => void;
  playVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  setPlaybackRate: (rate: number) => void;
  getAvailablePlaybackRates: () => number[];
  loadModule: (module: string) => void;
  unloadModule: (module: string) => void;
};
export type YouTubePlayerOptions = {
  videoId: string;
  host?: string;
  playerVars: Record<string, number | string>;
  events: {
    onReady: () => void;
    onStateChange: (event: YouTubePlayerState) => void;
    onError: (event: YouTubePlayerState) => void;
    onAutoplayBlocked?: () => void;
  };
};
export type YouTubeApi = {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayerInstance;
  PlayerState: { BUFFERING: number; CUED: number; ENDED: number; PLAYING: number };
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** The SoundCloud player behind the same shape, fetched only when a quiz uses it. */
export const loadSoundCloud = (): Promise<YouTubeApi> => import('./soundcloud').then((module) => module.loadSoundCloudApi());

/**
 * A YouTube Player object only gets its methods once the embedded iframe reports ready, so calling one earlier
 * (for instance Skip audio on a slow connection) throws and would take the whole Host screen down.
 */
export function callYouTubePlayer<M extends keyof YouTubePlayerInstance>(player: YouTubePlayerInstance | null, method: M, ...args: Parameters<YouTubePlayerInstance[M]>): void {
  try {
    const fn = player?.[method] as ((...rest: unknown[]) => unknown) | undefined;
    if (typeof fn === 'function') fn.apply(player, args);
  } catch {
    // The embed is already torn down; there is nothing left to stop.
  }
}

let youtubeApiPromise: Promise<YouTubeApi> | undefined;

export function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve, reject) => {
      const previousCallback = window.onYouTubeIframeAPIReady;
      const timeout = window.setTimeout(() => {
        youtubeApiPromise = undefined;
        reject(new Error('Could not load the YouTube player.'));
      }, 15_000);
      window.onYouTubeIframeAPIReady = () => {
        previousCallback?.();
        window.clearTimeout(timeout);
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('The YouTube player is unavailable.'));
      };
      if (!document.getElementById('tapquiz-youtube-api')) {
        const script = document.createElement('script');
        script.id = 'tapquiz-youtube-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => {
          window.clearTimeout(timeout);
          youtubeApiPromise = undefined;
          reject(new Error('Could not load the YouTube player.'));
        };
        document.head.appendChild(script);
      }
    });
  }
  return youtubeApiPromise;
}
