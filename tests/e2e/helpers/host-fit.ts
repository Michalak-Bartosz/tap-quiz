import { expect, type Browser, type Page } from '@playwright/test';
import { createRoom, openPhone, openSetup } from './room';
import { png } from './media';

const PICTURES = { wide: [600, 200], tall: [200, 500], square: [300, 300] } as const;
const SHORT = { text: 'Which one?', options: ['Paris', 'Rome', 'Oslo', 'Kyiv'] };
const LONG = {
  text: 'Which of these famous landmarks is shown in this photograph taken from the river at sunset, and in which city is it located?',
  options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'],
};

export type FitQuestion = { id: string; text: string; options: string[]; correctOptionIndex: number; timeLimit: number; imageUrl?: string; imageZoom?: number; kind?: 'ORDERING' | 'SLIDER'; slider?: { min: number; max: number; step: number; correct: number; tolerance: number } };

/** Picture questions in every shape (wide, tall, square) with 2 or 4 short or long answers. */
export function pictureQuestions(longFour: boolean, imageZoom?: number): FitQuestion[] {
  return Object.entries(PICTURES).flatMap(([name, [w, h]]) => [
    ...[2, 4].map((n) => ({ id: `${name}-short-${n}`, ...SHORT, options: SHORT.options.slice(0, n) })),
    { id: `${name}-long-2`, ...LONG, options: LONG.options.slice(0, 2) },
    ...(longFour ? [{ id: `${name}-long-4`, ...LONG }] : []),
  ].map((q) => ({ ...q, correctOptionIndex: 0, timeLimit: 30, imageUrl: png(w, h), ...(imageZoom ? { imageZoom } : {}) })));
}

/** Ordering questions with a picture (four items: the slots, the pool and the buttons take far more height than four answer tiles). */
export function orderingPictureQuestions(imageZoom?: number): FitQuestion[] {
  const items = { short: ['Egg', 'Larva', 'Pupa', 'Adult'], long: LONG.options };
  return Object.entries(PICTURES).flatMap(([name, [w, h]]) => (['short', 'long'] as const).map((length) => ({
    id: `${name}-ordering-${length === 'long' ? 'long-4' : 'short'}`, kind: 'ORDERING' as const, text: length === 'long' ? LONG.text : 'Put these in order.', options: items[length],
    correctOptionIndex: 0, timeLimit: 30, imageUrl: png(w, h), ...(imageZoom ? { imageZoom } : {}),
  })));
}

/** Opens a Host with one joined player and the game started on a custom quiz. Caller closes `context`. */
export async function startFitGame(browser: Browser, viewport: { width: number; height: number }, questions: FitQuestion[], nickname = 'Ola'): Promise<{ host: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({ viewport });
  // Many questions in a row: skip the 3-2-1 before each.
  const host = await openSetup(context, questions, { title: 'Fit quiz', rules: { getReady: false } });
  await openPhone(context, await createRoom(host), nickname, { viewport: null });
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  return { host, close: () => context.close() };
}

export const pageOverflow = (host: Page) => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

export type FitSize = { width: number; height: number; /** Include the long four-answer questions (they only fit tall windows). */ longFour: boolean };

/** Sizes written as `WxH`; the long four-answer questions only apply to tall windows unless `longFour` says otherwise. */
export const fitSizes = (list: string, longFour?: boolean): FitSize[] => list.split(',').map((entry) => {
  const [width, height] = entry.split('x').map(Number);
  return { width, height, longFour: longFour ?? height >= 1000 };
});

/** One game or practice round is played once; at every state the window is resized through all sizes, which is what a layout rule (CSS) is about. */
export async function expectFitsAtEverySize(page: Page, sizes: FitSize[], question: { id: string }, state: string, apply: (size: FitSize) => boolean = () => true) {
  for (const size of sizes) {
    if (!question.id.endsWith('long-4') || size.longFour) {
      if (!apply(size)) continue;
      await page.setViewportSize({ width: size.width, height: size.height });
      // Two frames let the resize observers run; then poll, because entrance animations may still be settling.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      let over = await pageOverflow(page);
      try { await expect.poll(async () => (over = await pageOverflow(page)), { timeout: 2000 }).toBeLessThanOrEqual(1); } catch { /* reported below */ }
      expect.soft(over, `${size.width}x${size.height} ${question.id} ${state} scrolls by ${over}px`).toBeLessThanOrEqual(1);
    }
  }
}
