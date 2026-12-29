import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkTrack, loadSoundCloudApi } from './soundcloud';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** A widget that only records, and the events it can be made to send. */
async function createPlayer(start = 0) {
  const listeners: Record<string, (data?: unknown) => void> = {};
  const widget = {
    bind: (name: string, listener: (data?: unknown) => void) => { listeners[name] = listener; },
    play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), setVolume: vi.fn(),
    getDuration: (reply: (milliseconds: number) => void) => reply(200_000),
  };
  const events = { READY: 'READY', PLAY: 'PLAY', PLAY_PROGRESS: 'PROGRESS', PAUSE: 'PAUSE', FINISH: 'FINISH', ERROR: 'ERROR' };
  vi.stubGlobal('window', { SC: { Widget: Object.assign(() => widget, { Events: events }) }, setTimeout, clearTimeout });
  vi.stubGlobal('document', { createElement: () => ({ replaceWith: vi.fn() }) });
  const api = await loadSoundCloudApi();
  const on = { onReady: vi.fn(), onStateChange: vi.fn(), onError: vi.fn() };
  const player = new api.Player({ replaceWith: vi.fn() } as unknown as HTMLElement, { videoId: 'https://soundcloud.com/a/b', playerVars: { start }, events: on });
  return {
    player, widget, on,
    states: () => on.onStateChange.mock.calls.map(([{ data }]) => data),
    ready: () => listeners.READY(),
    error: () => listeners.ERROR(),
    play: () => listeners.PLAY(),
    pause: () => listeners.PAUSE(),
    finish: () => listeners.FINISH(),
    at: (seconds: number) => listeners.PROGRESS({ currentPosition: seconds * 1000 }),
  };
}

describe('the SoundCloud player', () => {
  it('starts where it was asked to and counts as playing only once the position moves', async () => {
    const sc = await createPlayer(40);
    sc.ready();
    expect(sc.widget.seekTo).toHaveBeenCalledWith(40_000);
    expect(sc.on.onReady).toHaveBeenCalled();
    // The position reported by the seek alone.
    sc.at(40);
    sc.at(40);
    expect(sc.states()).toEqual([]);
    sc.player.playVideo();
    sc.at(40.2);
    expect(sc.states()).toEqual([1]);
    sc.at(40.5);
    expect(sc.player.getCurrentTime()).toBe(40.5);
    sc.pause();
    sc.finish();
    expect(sc.states()).toEqual([1, 2, 0]);
  });

  it('stays paused when the position still moves on after a pause, until it is started in the widget', async () => {
    const sc = await createPlayer();
    sc.ready();
    sc.player.playVideo();
    sc.at(0.1);
    sc.at(0.3);
    sc.player.pauseVideo();
    sc.pause();
    sc.at(0.31);
    sc.at(0.32);
    expect(sc.states()).toEqual([1, 2]);
    sc.play();
    sc.at(0.5);
    sc.at(0.7);
    expect(sc.states()).toEqual([1, 2, 1]);
  });

  it('makes a seek again that the widget dropped', async () => {
    const sc = await createPlayer();
    sc.ready();
    sc.player.seekTo(30, true);
    sc.player.playVideo();
    sc.at(0.1);
    sc.at(0.3);
    expect(sc.widget.seekTo).toHaveBeenCalledTimes(2);
    expect(sc.states()).toEqual([]);
  });

  it('is silent while a widget that dropped the first seek plays from 0:00', async () => {
    const sc = await createPlayer(60);
    sc.ready();
    sc.player.playVideo();
    expect(sc.widget.setVolume).toHaveBeenLastCalledWith(0);
    // An unmute or the slider must not open it either.
    sc.player.unMute();
    sc.player.setVolume(80);
    sc.at(0.1);
    sc.at(0.3);
    expect(sc.widget.seekTo).toHaveBeenLastCalledWith(60_000);
    expect(sc.widget.setVolume).toHaveBeenLastCalledWith(0);
    sc.at(60);
    sc.at(60.1);
    expect(sc.widget.setVolume).toHaveBeenLastCalledWith(80);
    expect(sc.states()).toEqual([1]);
    // Once it has sounded, a later start is heard at once.
    sc.player.pauseVideo();
    sc.pause();
    sc.widget.setVolume.mockClear();
    sc.player.seekTo(20, true);
    sc.player.playVideo();
    expect(sc.widget.setVolume).not.toHaveBeenCalled();
  });

  it('keeps a muted player silent once the clip is reached, and still looks for the clip after an early pause', async () => {
    const sc = await createPlayer(60);
    sc.ready();
    sc.player.mute();
    sc.player.playVideo();
    sc.player.pauseVideo();
    sc.pause();
    sc.player.playVideo();
    sc.at(0.1);
    sc.at(0.3);
    expect(sc.widget.seekTo).toHaveBeenCalledTimes(2);
    sc.at(60);
    sc.at(60.1);
    expect(sc.widget.setVolume).toHaveBeenLastCalledWith(0);
  });

  it('pauses a start that was taken back before any sound', async () => {
    const sc = await createPlayer();
    sc.ready();
    sc.player.playVideo();
    sc.player.pauseVideo();
    sc.at(0.1);
    sc.at(0.3);
    expect(sc.widget.pause).toHaveBeenCalledTimes(2);
    expect(sc.states()).toEqual([]);
  });

  it('keeps the volume over a mute', async () => {
    const sc = await createPlayer();
    sc.player.setVolume(60);
    sc.player.mute();
    sc.player.setVolume(30);
    sc.player.unMute();
    expect(sc.widget.setVolume.mock.calls.map(([volume]) => volume)).toEqual([60, 0, 30]);
  });

  it('leaves a slow widget to load, and gives up on one that never answers', async () => {
    vi.useFakeTimers();
    const sc = await createPlayer();
    vi.advanceTimersByTime(40_000);
    expect(sc.on.onError).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5_000);
    expect(sc.on.onError).toHaveBeenCalledTimes(1);
  });
  it('reports a track that is gone, and not that it is ready', async () => {
    const sc = await createPlayer();
    sc.error();
    sc.ready();
    expect(sc.on.onError).toHaveBeenCalledTimes(1);
    expect(sc.on.onReady).not.toHaveBeenCalled();
  });
});

describe('asking SoundCloud about a link', () => {
  const answer = (status: number, url?: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(
    url ? JSON.stringify({ html: `<iframe src="https://w.soundcloud.com/player/?visual=true&url=${encodeURIComponent(url)}"></iframe>` }) : '', { status })));

  it('gives the track behind it, and tells a profile, a missing and a closed one apart', async () => {
    answer(200, 'https://api.soundcloud.com/tracks/5');
    expect(await checkTrack('https://on.soundcloud.com/abc')).toEqual({ state: 'ok', track: 'https://api.soundcloud.com/tracks/5' });
    answer(200, 'https://api.soundcloud.com/users/5');
    expect(await checkTrack('https://soundcloud.com/a')).toEqual({ state: 'notTrack' });
    for (const [status, state] of [[404, 'missing'], [403, 'blocked'], [500, 'unknown']] as const) {
      answer(status);
      expect(await checkTrack('https://soundcloud.com/a/b')).toEqual({ state });
    }
  });
});
