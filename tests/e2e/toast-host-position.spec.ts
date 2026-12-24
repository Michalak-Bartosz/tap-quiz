import { expect, test } from '@playwright/test';
import { openQuiz, seedQuiz } from './helpers/room';

// A Host toast (many Players, failed media preload...) must leave the Close Room button and the player count alone.
for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`Host toasts avoid the Close Room button (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const q = { id: 'a', text: 'What is 2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 };
    await seedQuiz(context, [q], { title: 'Toast quiz', rules: null });
    const page = await openQuiz(context, 'Toast quiz');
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
