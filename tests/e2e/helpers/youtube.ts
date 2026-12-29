import type { BrowserContext, Page } from '@playwright/test';

type Options = {
  duration?: number;
  currentTime?: number;
  /** A play request reports nothing until the test calls `start()`: an ad, a slow or a blocked start. */
  manual?: boolean;
  /** The visible embed never reports ready (a slow connection), so it has no methods yet. */
  neverReady?: boolean;
  /** The video cannot be loaded; `'once'` fails only the first embed. */
  broken?: boolean | 'once';
  /** YouTube cuts the first `cut` embeds short (error 5), as it does to some sessions past the first minute. */
  cut?: number;
};

/** What the fake records about the visible embed; the hidden preloader is left out. */
export type YouTubeProbe = {
  created: number;
  embeds: { start: number; credentialless: boolean }[];
  /** Every time the embed was told to play, by `playVideo` or by a seek that starts it. */
  playRequests: number;
  /** Every time it really started playing. */
  starts: number;
  seeks: number[];
  mutes: number;
  /** What the embed does right now: whether it plays, and whether it would be heard. */
  playing: boolean;
  muted: boolean;
  vars?: Record<string, number | string>;
  start: () => void;
  end: () => void;
  /** The network stalls in the middle of the clip. */
  buffer: () => void;
  /** YouTube stops sending the video in the middle of the clip (error 5). */
  cut: () => void;
};

/**
 * A fake of the YouTube IFrame API that behaves like the real one where it matters for sound: `seekTo` on a video that is
 * not paused (not started yet, cued or ended) starts playing it, and `cueVideoById` does not.
 */
export async function stubYouTube(target: BrowserContext | Page, options: Options = {}): Promise<void> {
  await target.addInitScript(({ duration = 30, currentTime = 1, manual, neverReady, broken, cut = 0 }: Options) => {
    const UNSTARTED = -1, ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3, CUED = 5;
    const probe: YouTubeProbe = { embeds: [], created: 0, playRequests: 0, starts: 0, seeks: [], mutes: 0, playing: false, muted: false, start: () => undefined, end: () => undefined, buffer: () => undefined, cut: () => undefined };
    const w = window as unknown as { __yt: YouTubeProbe; YT: unknown };
    w.__yt = probe;
    w.YT = {
      PlayerState: { BUFFERING, CUED, ENDED, PLAYING },
      Player: function FakePlayer(this: Record<string, unknown>, element: HTMLElement, config: { playerVars: Record<string, number | string>; events: { onReady: () => void; onStateChange: (event: { data: number }) => void; onError: (event: { data: number }) => void } }) {
        const preloader = element.style.left === '-10000px';
        let state = UNSTARTED;
        let destroyed = false;
        const fails = broken === true || (broken === 'once' && probe.created === 0);
        // The fragment each embed was asked for, and whether it was given storage of its own.
        if (!preloader) probe.embeds.push({ start: Number(config.playerVars.start), credentialless: element.hasAttribute('credentialless') });
        const enter = (next: number) => {
          if (destroyed || state === next) return;
          state = next;
          if (!preloader) probe.playing = next === PLAYING;
          if (!preloader && next === PLAYING) probe.starts += 1;
          config.events.onStateChange({ data: next });
        };
        const play = () => {
          probe.playRequests += 1;
          if (!manual && !fails) enter(PLAYING);
        };
        if (!preloader && neverReady) return;
        this.destroy = () => { destroyed = true; };
        this.cueVideoById = () => setTimeout(() => enter(CUED), 0);
        if (!preloader) {
          probe.created += 1;
          probe.vars = config.playerVars;
          probe.start = () => enter(PLAYING);
          probe.end = () => enter(ENDED);
          probe.buffer = () => enter(BUFFERING);
          probe.cut = () => config.events.onError({ data: 5 });
          this.unloadModule = () => undefined;
          this.loadModule = () => undefined;
          this.playVideo = play;
          this.pauseVideo = () => { if (state === PLAYING || state === ENDED) enter(PAUSED); };
          this.seekTo = (seconds: number) => {
            probe.seeks.push(seconds);
            if (state !== PAUSED && state !== PLAYING) play();
          };
          this.getCurrentTime = () => currentTime;
          this.getDuration = () => duration;
          this.mute = () => { probe.mutes += 1; probe.muted = true; };
          this.unMute = () => { probe.muted = false; };
          this.isMuted = () => probe.muted;
          this.getVolume = () => 100;
          this.setVolume = () => undefined;
        }
        setTimeout(() => {
          config.events.onReady();
          if (fails) config.events.onError({ data: 150 });
          else if (probe.created <= cut && !preloader) config.events.onError({ data: 5 });
        }, 0);
      },
    };
  }, options);
}

type ProbeWindow = { __yt: YouTubeProbe };

/** The test's handle on the fake embed. */
export const youtube = (page: Page) => ({
  /** The clip begins (for a `manual` fake, or after a pause). */
  start: () => page.evaluate(() => (window as unknown as ProbeWindow).__yt.start()),
  end: () => page.evaluate(() => (window as unknown as ProbeWindow).__yt.end()),
  buffer: () => page.evaluate(() => (window as unknown as ProbeWindow).__yt.buffer()),
  cut: () => page.evaluate(() => (window as unknown as ProbeWindow).__yt.cut()),
  read: () => page.evaluate(() => {
    const { embeds, created, playRequests, starts, seeks, mutes, playing, muted, vars } = (window as unknown as ProbeWindow).__yt;
    return { embeds, created, playRequests, starts, seeks, mutes, playing, muted, vars };
  }),
});
