import { expect, test, type BrowserContext } from '@playwright/test';
import { pageOverflow } from './helpers/host-fit';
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

// Regression: under the question, the revealed picture pushed the last answer bars behind the pinned buttons.
test('a result with a zoomed picture and long answers fits the Host screen', async ({ context }) => {
  const options = ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'];
  await seedQuiz(context, [{ id: 'z', text: 'Which of these famous landmarks is shown in this photograph, and in which city is it located?', options, correctOptionIndex: 1, timeLimit: 60, imageUrl: png(200, 500), imageZoom: 3 }], { title: 'Tall zoom quiz', rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const host = await openQuiz(context, 'Tall zoom quiz', (page) => page.setViewportSize({ width: 1024, height: 768 }));
  const link = await createRoom(host);
  for (const name of ['Ola', 'Bob']) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.reveal-image img')).toBeVisible();
  for (const [width, height] of [[1024, 768], [1366, 768], [1920, 1080]]) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => pageOverflow(host), { message: `${width}x${height}` }).toBeLessThanOrEqual(0);
  }
});

// The picture is what the room looks at: it had a quarter of the screen on the question and under a tenth on the result.
// A short ranking stands beside it, a longer one moves the question on top; both keep the page on one screen.
for (const [players, onQuestion, onResult] of [[2, 0.3, 0.25], [6, 0.25, 0.15]]) test(`a short picture question gives the picture its room with ${players} Players`, async ({ context }) => {
  await seedQuiz(context, [{ id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit: 60, imageUrl: png(1280, 720), imageZoom: 2 }], { title: 'Big picture quiz', rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const host = await openQuiz(context, 'Big picture quiz', (page) => page.setViewportSize({ width: 1366, height: 768 }));
  const link = await createRoom(host);
  for (const name of ['Ola', 'Bob', 'Ania', 'Piotr', 'Zosia', 'Kuba'].slice(0, players)) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(players);
  const expectRoom = async (least: number) => {
    for (const [width, height] of [[1366, 768], [1920, 1080]]) {
      await host.setViewportSize({ width, height });
      await expect.poll(async () => {
        const box = (await host.locator('.image-stage').boundingBox())!;
        return box.width * box.height / (width * height);
      }, { message: `${width}x${height}` }).toBeGreaterThan(least);
      await expect.poll(() => pageOverflow(host), { message: `${width}x${height}` }).toBeLessThanOrEqual(0);
    }
  };
  await host.getByRole('button', { name: /Start game/ }).click();
  await expectRoom(onQuestion);
  await host.getByRole('button', { name: /End question/ }).click();
  await expectRoom(onResult);
});
