import { expect, test, type BrowserContext } from '@playwright/test';
import { expectZoomedOut, recordReveal } from './helpers/reveal';
import { createRoom, openPhone, openQuiz, seedQuiz } from './helpers/room';
import { png } from './helpers/media';

const quiz = (timeLimit: number, media: Record<string, boolean>) => ({ title: 'Host zoom quiz', description: '', questions: [
  { id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit, imageUrl: png(400, 300), imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3, ...media },
  { id: 'n', text: 'Second?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30 },
] });

async function startRoom(context: BrowserContext, timeLimit: number, media: Record<string, boolean> = {}) {
  const seeded = quiz(timeLimit, media);
  await seedQuiz(context, seeded.questions, { title: seeded.title, rules: null });
  const host = await openQuiz(context, 'Host zoom quiz', (page) => page.setViewportSize({ width: 1280, height: 720 }));
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ola');
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.bringToFront(); // a page in the background does not tick its animation clock
  return { host, phone };
}

async function expectGlide(page: import('@playwright/test').Page) {
  const samples = await expectZoomedOut(page);
  // Between the two ends there are intermediate frames and the scale never goes back up.
  expect(samples.filter((value) => value > 1.15 && value < 2.85).length).toBeGreaterThan(4);
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeLessThanOrEqual(samples[i - 1] + 0.01);
}

test('the summary picture glides out on the Host after End question', async ({ context }) => {
  const { host } = await startRoom(context, 30);
  await recordReveal(host);
  await host.getByRole('button', { name: /End question/ }).click();
  await expectGlide(host);
});

test('the summary picture glides out on the Host when every Player answered (auto end)', async ({ context }) => {
  const { host, phone } = await startRoom(context, 30);
  await recordReveal(host);
  await phone.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await expectGlide(host);
});

test('the summary picture glides out on the Host when time runs out', async ({ context }) => {
  const { host } = await startRoom(context, 5);
  await recordReveal(host);
  await expect(host.locator('.reveal-image img')).toBeVisible({ timeout: 15_000 });
  await expectGlide(host);
});

test('a question can open its picture in cinema mode and keep it zoomed after the answer', async ({ context }) => {
  const { host } = await startRoom(context, 30, { autoCinema: true, imageRevealZoomOut: false });
  await expect(host.locator('.host-question-body')).toHaveClass(/is-cinema/);
  await host.screenshot({ path: '/tmp/cinema-picture.png' });
  await host.keyboard.press('f');
  await host.getByRole('button', { name: /End question/ }).click();
  const picture = host.locator('.reveal-image img');
  await expect(picture).toBeVisible();
  // Longer than the pause before a zoom-out starts and the glide itself.
  await host.waitForTimeout(2500);
  expect(await picture.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a)).toBeCloseTo(3, 1);
});
