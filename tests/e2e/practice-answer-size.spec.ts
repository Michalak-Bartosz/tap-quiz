import { expect, test } from '@playwright/test';

const SHAPES = [
  { name: 'tall window', width: 700, height: 1900 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'wide desktop', width: 1920, height: 1080 },
  { name: 'small laptop', width: 1280, height: 720 },
];

for (const shape of SHAPES) {
  test(`Practice answer tiles stay reasonably tall and fit the window (${shape.name})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: shape.width, height: shape.height } });
    await context.addInitScript(() => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'dark', hapticsEnabled: false }));
      const question = { id: 'a', text: 'What do koalas mostly eat?', options: ['Eucalyptus leaves', 'Bamboo shoots', 'Tree bark', 'Acacia flowers'], correctOptionIndex: 0, timeLimit: 60 };
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'k', quiz: { title: 'Koala quiz', description: '', questions: [question] } }]));
    });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Practice/ }).first().click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    const tiles = page.locator('.answer-board .answer-option');
    await expect(tiles).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      const box = (await tiles.nth(i).boundingBox())!;
      expect(box.height).toBeLessThanOrEqual(250);
      expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    }
    await context.close();
  });
}
