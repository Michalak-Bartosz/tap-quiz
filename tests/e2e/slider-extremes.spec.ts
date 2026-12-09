import { expect, test } from '@playwright/test';

test('a slider with huge values never overflows the phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'huge-slider',
      quiz: {
        title: 'Huge slider', description: '',
        questions: [{ id: 'sl', text: 'How big?', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 20, slider: { min: 0, max: 1e21, step: 1e18, correct: 5e20, tolerance: 0 } }],
      },
    }]));
  });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Huge slider' }).getByRole('button', { name: /Practice/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.slider-value')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});

test('a quiz with a very long unbroken title and description stays inside the library column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'long-title',
      quiz: {
        title: 'W'.repeat(70), description: 'D'.repeat(180),
        questions: [{ id: 'a', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1 }],
      },
    }]));
  });
  await page.goto('/');
  await expect(page.locator('.quiz-card').filter({ hasText: 'WWWW' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
