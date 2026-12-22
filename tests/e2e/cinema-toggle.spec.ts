import { expect, test } from '@playwright/test';

const PICTURE = 'https://img.test/a.svg';

// On a phone the media is a thumbnail: the cinema switch must not sit on top of it (it floats there on wide screens).
for (const viewport of [{ width: 390, height: 844 }, { width: 667, height: 375 }]) {
  test(`the cinema switch leaves the picture uncovered on a phone (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route(PICTURE, (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"/>' }));
    await page.addInitScript((imageUrl) => {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      const question = { id: 'a', text: 'Who?', options: ['A', 'B'], correctOptionIndex: 0, timeLimit: 30, imageUrl };
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'p', quiz: { title: 'Picture quiz', description: '', questions: [question] } }]));
    }, PICTURE);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    const picture = page.locator('.practice-media .host-question-image').first();
    await expect(picture).toBeVisible();
    await expect.poll(async () => {
      const [media, toggle] = [await picture.boundingBox(), await page.locator('.cinema-toggle').boundingBox()];
      return toggle!.y - (media!.y + media!.height);
    }).toBeGreaterThanOrEqual(0);
  });
}
