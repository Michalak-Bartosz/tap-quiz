import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Player, RoomSnapshot } from '../domain';
import { renderPodiumImage } from './podiumImage';

/** Every text the picture was given, in drawing order: there is no canvas in node, so the context only records. */
async function drawnTexts(players: Player[]): Promise<string[]> {
  const texts: string[] = [];
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, key) => {
      if (key === 'fillText') return (text: string) => texts.push(text);
      if (key === 'measureText') return (text: string) => ({ width: text.length * 30 });
      return target[key as string] ?? (() => {});
    },
  });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }));
  vi.stubGlobal('document', {
    documentElement: {},
    createElement: () => ({ getContext: () => context, toBlob: (done: (blob: Blob) => void) => done(new Blob()) }),
  });
  await renderPodiumImage({ quiz: { title: 'Quiz' }, players, teams: [], teamMode: false } as unknown as RoomSnapshot, 'en');
  return texts;
}

const person = (nickname: string, score: number, lives?: number): Player =>
  ({ id: nickname, token: nickname, nickname, score, connected: true, correctAnswers: 1, reactionMs: 1, ...(lives === undefined ? {} : { lives }) });

describe('renderPodiumImage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the lives that put a Player above one with more points', async () => {
    const texts = await drawnTexts([person('Ola', 200, 2), person('Bob', 900, 0)]);
    expect(texts).toContain('♥ 2');
    expect(texts).toContain('♥ 0');
  });

  it('writes the points like the screens do and cuts a long name short of them', async () => {
    const texts = await drawnTexts([person('Maximilian von Lange', 1_234_500)]);
    expect(texts).toContain('1,234,500');
    const name = texts.find((text) => text.startsWith('Maximilian'))!;
    // 30 px a letter: the name has what is left between its left edge and the score.
    expect(name.length * 30).toBeLessThanOrEqual(1080 - 120 - '1,234,500'.length * 30 - 24 - 250);
    expect(name).toMatch(/…$/);
  });

  it('draws no hearts in a game without lives', async () => {
    const texts = await drawnTexts([person('Ola', 200), person('Bob', 900)]);
    expect(texts.join(' ')).not.toContain('♥');
  });
});
