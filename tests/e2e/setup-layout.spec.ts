import { expect, test } from '@playwright/test';
import { choose, useEnglish } from './helpers/app';

// The explanation on the Setup screen may only stay pinned while it has its own column; stacked over the form it must scroll away.
for (const { width, height, pinned } of [
  { width: 1280, height: 720, pinned: true },
  { width: 940, height: 700, pinned: false },
  { width: 1280, height: 500, pinned: false },
]) {
  test(`Setup explanation never covers the form at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator('.quiz-card .quiz-select').first().click();
    await page.getByRole('button', { name: /Set up a Room/ }).click();
    const copy = page.locator('.setup-copy');
    const form = page.locator('.setup-options');
    await expect(copy).toHaveCSS('position', pinned ? 'sticky' : 'static');
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const [a, b] = [(await copy.boundingBox())!, (await form.boundingBox())!];
    const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap).toBe(false);
  });
}

test('a saved rule set with a one-word name stays inside a narrow phone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_rule_presets_v1', JSON.stringify([{ id: 'long', name: 'W'.repeat(30), options: {} }])));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./');
  await page.locator('.quiz-card .quiz-select').first().click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.locator('.saved-preset')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('the length estimate follows the time per question picked in the rules', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.locator('.quiz-card .quiz-select').first().click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  const card = page.locator('.setup-quiz-card');
  const questions = Number(/(\d+) questions/.exec(await card.innerText())![1]);
  await page.locator('.room-advanced > summary').click();
  for (const seconds of [10, 60]) {
    await choose(page, 'Time per question', `${seconds} s for every question`);
    await expect(card).toContainText(`about ${Math.ceil(questions * seconds / 60)} min`);
  }
});
