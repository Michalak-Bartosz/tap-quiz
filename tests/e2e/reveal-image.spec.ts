import { expect, test, type Page } from '@playwright/test';
import { expectZoomedOut, recordReveal } from './helpers/reveal';
import { createRoom, openPhone, seedQuiz } from './helpers/room';
import { png } from './helpers/media';

const QUIZ = { title: 'Reveal picture quiz', description: '', questions: [
  { id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(400, 300), imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3 },
  { id: 'n', text: 'Plain picture?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(400, 300) },
] };

const SHAPES = [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }];
const imageScale = (page: Page) => page.locator('.reveal-image img').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

async function seed(page: Page, reducedMotion = false) {
  await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  await seedQuiz(page.context(), QUIZ.questions, { title: QUIZ.title, rules: null });
}

for (const shape of SHAPES) {
  test(`Practice feedback keeps the zoomed picture, fits the screen and zooms out to the whole frame (${shape.width}x${shape.height})`, async ({ page }) => {
    await page.setViewportSize(shape);
    await seed(page);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await expect(page.locator('.image-stage').getByRole('button', { name: 'Reset zoom' })).toContainText('300%');
    await recordReveal(page);
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await expectZoomedOut(page);
    await expect(page.locator('.reveal-image').getByRole('button', { name: 'Reset zoom' })).toHaveCount(0);
    const next = page.locator('.practice-feedback .button-primary');
    const box = (await next.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    // The next question has no starting zoom: its feedback shows no extra picture.
    await next.click();
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await expect(page.locator('.reveal-image')).toHaveCount(0);
  });
}

test('with reduced motion the picture settles on the whole frame without a glide', async ({ page }) => {
  await seed(page, true);
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await page.locator('.answer-board .answer-option').nth(1).click();
  await expect(page.locator('.reveal-image img')).toBeVisible();
  await expect.poll(() => imageScale(page), { timeout: 4000 }).toBeCloseTo(1, 1);
  const transition = await page.locator('.reveal-image img').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(parseFloat(transition)).toBeLessThan(0.001);
});

for (const shape of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 800, height: 1000 }]) {
  test(`Host summary keeps the zoomed picture and zooms out, answers, score and Next stay on screen (${shape.width}x${shape.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: shape });
    const host = await context.newPage();
    await seed(host);
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    const link = await createRoom(host);
    await openPhone(context, link, 'Ola');
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await host.getByRole('button', { name: /Start game/ }).click();
    await recordReveal(host);
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.correct-reveal')).toBeVisible();
    await expectZoomedOut(host);
    const next = host.getByRole('button', { name: /Next question/ });
    const box = (await next.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    const image = (await host.locator('.reveal-image').boundingBox())!;
    expect(image.y + image.height).toBeLessThanOrEqual(shape.height);
    expect(image.height).toBeGreaterThan(120);
    await next.click();
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.correct-reveal')).toBeVisible();
    await expect(host.locator('.reveal-image')).toHaveCount(0);
    await context.close();
  });
}

test('the Practice summary picture uses the free space (not a thumbnail) on phone and desktop', async ({ page }) => {
  await seed(page);
  for (const [shape, minHeight] of [[{ width: 390, height: 844 }, 200], [{ width: 1280, height: 720 }, 330], [{ width: 844, height: 390 }, 160]] as const) {
    await page.setViewportSize(shape);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.reveal-image img')).toBeVisible();
    const box = (await page.locator('.reveal-image').boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(minHeight);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
});
