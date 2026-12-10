import { expect, test } from '@playwright/test';

// A sideways phone must not get toasts over the top of the page (question, score).
test('toasts sit in the bottom corner on a landscape phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 667, height: 375 } });
  const page = await context.newPage();
  await page.goto('/');
  const box = await page.evaluate(() => {
    const viewport = document.createElement('div');
    viewport.className = 'toast-viewport';
    viewport.innerHTML = '<div class="toast-item"><span class="toast-message">A new version of TapQuiz is available.</span></div>';
    document.body.appendChild(viewport);
    const rect = viewport.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, width: rect.width };
  });
  expect(box.top).toBeGreaterThan(375 / 2);
  expect(box.bottom).toBeLessThanOrEqual(375);
  expect(box.width).toBeLessThanOrEqual(667 * 0.52 + 1);
  await context.close();
});
