import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Question } from '../domain';
import { preloadMediaQuestion } from './mediaPreload';

class FakeMedia extends EventTarget {
  preload = '';
  src = '';
  readyState = 0;
  load() {}
  pause() {}
  removeAttribute() {}
}

let media: FakeMedia;
beforeEach(() => {
  vi.useFakeTimers();
  media = new FakeMedia();
  vi.stubGlobal('document', { createElement: () => media });
  vi.stubGlobal('window', { setTimeout, clearTimeout });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const clip = { audioSourceType: 'url', audioUrl: 'https://example.com/clip.mp3' } as Question;

test('a browser that stops after the metadata counts the clip as ready', async () => {
  const done = preloadMediaQuestion(clip);
  media.readyState = 1;
  media.dispatchEvent(new Event('suspend'));
  await expect(done).resolves.toBeUndefined();
});

test('a clip still buffering at the time limit is ready, one that never read is not', async () => {
  const slow = preloadMediaQuestion(clip, 100);
  media.readyState = 3;
  vi.advanceTimersByTime(100);
  await expect(slow).resolves.toBeUndefined();

  media = new FakeMedia();
  const dead = preloadMediaQuestion(clip, 100);
  media.dispatchEvent(new Event('suspend'));
  const failed = expect(dead).rejects.toThrow('timed out');
  vi.advanceTimersByTime(100);
  await failed;
});
