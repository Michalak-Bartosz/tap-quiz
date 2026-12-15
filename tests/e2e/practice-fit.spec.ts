import { expect, test, type Page } from '@playwright/test';
import { pageOverflow, pictureQuestions } from './helpers/host-fit';

// Practice with a picture must not scroll, neither on the question nor on the result (same rules as the Host: host-fit.css).
const SIZES = (process.env.FIT_SIZES ?? '1280x720,1366x768,1920x1080,3840x2160,900x700,1100x900,768x1024,1024x600,390x844,667x375')
  .split(',').map((s) => s.split('x').map(Number) as [number, number]);

async function openPractice(page: Page) {
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).getByRole('button', { name: /Practice/ }).first().click();
  await page.getByRole('button', { name: /Start practice/ }).click();
}

for (const [width, height] of SIZES) {
  for (const zoom of [undefined, 2]) {
    test(`Practice with a picture fits without scrolling (${width}x${height}${zoom ? ', zoomed picture' : ''})`, async ({ browser }) => {
      const questions = pictureQuestions(height >= 1000, zoom);
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript((quiz) => {
        if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
        localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
        localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'pf', quiz }]));
      }, { title: 'Fit quiz', description: '', questions });
      const page = await context.newPage();
      await openPractice(page);
      for (let i = 0; i < questions.length; i++) {
        await expect(page.locator('.practice-play .host-question-image, .practice-play img').first()).toBeVisible();
        await expect(page.locator('.practice-play .player-question-text')).toHaveText(questions[i].text);
        await page.waitForTimeout(150);
        const over = await pageOverflow(page);
        expect.soft(over, `${width}x${height}${zoom ? "z" : ""} ${questions[i].id} question scrolls by ${over}px`).toBeLessThanOrEqual(1);
        await page.locator('.answer-board .answer-option').nth(1).click();
        await expect(page.locator('.practice-feedback')).toBeVisible();
        await page.waitForTimeout(150);
        const overFeedback = await pageOverflow(page);
        expect.soft(overFeedback, `${width}x${height}${zoom ? "z" : ""} ${questions[i].id} result scrolls by ${overFeedback}px`).toBeLessThanOrEqual(1);
        await page.locator('.practice-feedback .button-primary').click();
      }
      await context.close();
    });
  }
}
