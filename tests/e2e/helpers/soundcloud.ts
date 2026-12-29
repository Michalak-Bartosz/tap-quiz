import type { BrowserContext, Page } from '@playwright/test';

/** What the fake widget was told, read from the app's page. */
export type SoundCloudProbe = { created: number; url: string; plays: number; seeks: number[]; volume: number; playing: boolean };

/**
 * A fake of SoundCloud's oEmbed answer and widget script, with the habits that matter: a seek also reports PLAY while
 * nothing plays, only the position moving on shows that the track runs, it still moves on by a moment after a pause, and a
 * track that is gone errors and then says it
 * is ready. Paths of the oEmbed link: `/…/gone` is missing, `/…/closed` may not be embedded, one part is a profile.
 */
export async function stubSoundCloud(target: BrowserContext | Page): Promise<void> {
  await target.route('https://soundcloud.com/oembed**', (route) => {
    const path = new URL(new URL(route.request().url()).searchParams.get('url')!).pathname;
    if (path.endsWith('/gone')) return route.fulfill({ status: 404, body: '', headers: { 'access-control-allow-origin': '*' } });
    if (path.endsWith('/closed')) return route.fulfill({ status: 403, body: '', headers: { 'access-control-allow-origin': '*' } });
    const api = encodeURIComponent('https://api.soundcloud.com/tracks/123');
    return route.fulfill({ json: { html: `<iframe src="https://w.soundcloud.com/player/?visual=true&url=${api}"></iframe>` }, headers: { 'access-control-allow-origin': '*' } });
  });
  await target.route('https://w.soundcloud.com/player/?**', (route) => route.fulfill({ body: '<!doctype html><title>widget</title>', contentType: 'text/html' }));
  await target.route('https://w.soundcloud.com/player/api.js', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `(() => {
      const probe = window.__sc = { created: 0, url: '', plays: 0, seeks: [], volume: 100, playing: false };
      const Events = { READY: 'ready', PLAY: 'play', PLAY_PROGRESS: 'progress', PAUSE: 'pause', FINISH: 'finish', ERROR: 'error' };
      window.SC = { Widget: Object.assign((frame) => {
        const listeners = {};
        const emit = (name, data) => setTimeout(() => listeners[name]?.(data), 0);
        let position = 0;
        let timer = 0;
        const gone = frame.src.includes('gone');
        probe.created += 1;
        probe.url = frame.src;
        const halt = () => { clearInterval(timer); timer = 0; probe.playing = false; };
        return {
          bind: (name, listener) => {
            listeners[name] = listener;
            if (name === Events.ERROR) setTimeout(() => { if (gone) emit(Events.ERROR); emit(Events.READY); }, 20);
          },
          getDuration: (reply) => setTimeout(() => reply(gone ? null : 200000), 0),
          play: () => {
            probe.plays += 1;
            if (timer) return;
            probe.playing = true;
            emit(Events.PLAY);
            timer = setInterval(() => { position += 100; emit(Events.PLAY_PROGRESS, { currentPosition: position }); }, 100);
          },
          pause: () => {
            if (!timer) return;
            halt();
            emit(Events.PAUSE);
            for (const tail of [1, 2]) emit(Events.PLAY_PROGRESS, { currentPosition: position += tail });
          },
          seekTo: (milliseconds) => {
            probe.seeks.push(milliseconds / 1000);
            position = milliseconds;
            if (!timer) emit(Events.PLAY);
            emit(Events.PLAY_PROGRESS, { currentPosition: position });
          },
          setVolume: (volume) => { probe.volume = volume; },
        };
      }, { Events }) };
    })();`,
  }));
}

/** Before the app has loaded the widget script there is nothing to tell. */
export const soundCloud = (page: Page) => page.evaluate((): SoundCloudProbe => (window as unknown as { __sc?: SoundCloudProbe }).__sc
  ?? { created: 0, url: '', plays: 0, seeks: [], volume: 0, playing: false });
