import { expect, test } from '@playwright/test';
import { pageOverflow, pictureQuestions, startFitGame } from './helpers/host-fit';

// Regression: a question with a picture made the Host page scroll even though the answers had room: the picture's height reserve was ~20px short of the real page chrome, and four stacked tiles did not shrink with the window height.
for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
  test(`a question with a picture and answers fits the Host screen without scrolling (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const questions = pictureQuestions(viewport.height >= 1000);
    const { host, close } = await startFitGame(browser, viewport, questions);
    for (let i = 0; i < questions.length; i++) {
      await expect(host.locator('.host-question-image')).toBeVisible();
      await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
      await host.waitForTimeout(150);
      const over = await pageOverflow(host);
      expect.soft(over, `${questions[i].id} scrolls by ${over}px`).toBeLessThanOrEqual(1);
      if (i === questions.length - 1) break;
      await host.getByRole('button', { name: /End question/ }).click();
      await host.getByRole('button', { name: /Next question/ }).click();
    }
    await close();
  });
}
