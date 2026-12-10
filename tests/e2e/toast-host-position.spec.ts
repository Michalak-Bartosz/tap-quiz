import { expect, test } from '@playwright/test';

// A Host toast (many Players, failed media preload...) must leave the Close Room button and the player count alone.
for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`Host toasts avoid the Close Room button (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      const q = { id: 'a', text: 'What is 2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 };
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'i', quiz: { title: 'Toast quiz', description: '', questions: [q] } }]));
    });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Toast quiz' }).locator('.quiz-select').click();
    await page.getByRole('button', { name: /Set up a Room/ }).click();
    await page.getByRole('button', { name: /Create Room/ }).click();
    await expect(page.getByRole('button', { name: /Close Room/ })).toBeVisible();
    const toast = await page.evaluate(() => {
      const viewportEl = document.createElement('div');
      viewportEl.className = 'toast-viewport';
      viewportEl.innerHTML = '<div class="toast-item"><span class="toast-message">More than 20 Players are connected. Expect some lag.</span><button class="toast-action">Dismiss</button></div>';
      document.body.appendChild(viewportEl);
      const r = viewportEl.getBoundingClientRect();
      return { left: r.left, right: r.right, bottom: r.bottom };
    });
    const close = (await page.getByRole('button', { name: /Close Room/ }).boundingBox())!;
    const overlapsX = toast.right > close.x && toast.left < close.x + close.width;
    const overlapsY = toast.bottom > close.y;
    expect(overlapsX && overlapsY).toBe(false);
    await context.close();
  });
}
