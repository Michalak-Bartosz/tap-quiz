import { expect, type Browser, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

function png(width: number, height: number): string {
  const raw = Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 120)])));
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buffer: Buffer) => { let c = 0xffffffff; for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(body));
    return Buffer.concat([head, body, tail]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${file.toString('base64')}`;
}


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
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    // Many questions in a row: skip the 3-2-1 before each.
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ getReady: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'hf', quiz }]));
  }, { title: 'Fit quiz', description: '', questions });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(nickname);
  await phone.getByRole('button', { name: /Join/ }).click();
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
