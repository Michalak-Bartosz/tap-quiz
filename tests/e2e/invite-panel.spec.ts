import { expect, test } from '@playwright/test';

const sizes = [{ width: 320, height: 640 }, { width: 800, height: 600 }, { width: 1280, height: 720 }, { width: 3840, height: 2160 }];

for (const size of sizes) {
  test(`the lobby invite panel keeps its buttons inside the card and 44px tall at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'q', quiz: { title: 'Quiz', description: '', questions: [{ id: 'a', text: '2+2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] } }]));
    });
    await page.goto('/');
    await page.locator('.quiz-card').first().locator('.quiz-select').click();
    await page.locator('button.button-primary').last().click();
    await page.locator('button.button-primary').last().click();
    await expect(page.locator('.invite-panel')).toBeVisible();
    const geometry = await page.evaluate(() => {
      const panel = document.querySelector('.invite-panel')!.getBoundingClientRect();
      const inside = [...document.querySelectorAll('.invite-actions .button')].map((node) => node.getBoundingClientRect());
      const buttons = [...inside, ...[...document.querySelectorAll('.room-heading .button')].map((node) => node.getBoundingClientRect())];
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        outside: inside.filter((box) => box.left < panel.left - 1 || box.right > panel.right + 1).length,
        shortest: Math.min(...buttons.map((box) => box.height)),
      };
    });
    expect(geometry.pageOverflow).toBeLessThanOrEqual(0);
    expect(geometry.outside).toBe(0);
    expect(geometry.shortest).toBeGreaterThanOrEqual(43.5);
    expect(await page.locator('.invite-actions .button').count()).toBeGreaterThan(0);
  });
}
