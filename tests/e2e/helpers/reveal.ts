import { expect, type Page } from '@playwright/test';

/*
 * The answer-summary picture shows its starting zoom for 0.7 s and then glides out. Reading the scale after the picture appears
 * races that pause (a busy runner reads too late and sees the end state), so the page records it itself, from before the summary
 * is opened.
 */
type Recorder = { __reveal?: number[]; __revealTimer?: number };

/** Starts recording the picture's scale every 40 ms. Call before the action that opens the summary. */
export const recordReveal = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Recorder;
  window.clearInterval(w.__revealTimer);
  const samples: number[] = (w.__reveal = []);
  w.__revealTimer = window.setInterval(() => {
    const img = document.querySelector('.reveal-image img');
    if (!img) return;
    const scale = new DOMMatrixReadOnly(getComputedStyle(img).transform).a;
    // Until the picture is measured it has no zoom yet.
    if (samples.length || scale > 1.01) samples.push(scale);
  }, 40);
});

const samplesOf = (page: Page) => page.evaluate(() => (window as unknown as Recorder).__reveal ?? []);

/** The picture opened zoomed in and has come to rest on the whole frame. Returns everything recorded. */
export async function expectZoomedOut(page: Page): Promise<number[]> {
  await expect.poll(async () => (await samplesOf(page)).at(-1) ?? 0, { timeout: 10_000 }).toBeCloseTo(1, 1);
  const samples = await samplesOf(page);
  expect(samples[0]).toBeGreaterThan(2.5);
  return samples;
}
