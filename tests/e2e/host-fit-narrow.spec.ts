import { expect, test } from '@playwright/test';
import { pageOverflow, pictureQuestions, startFitGame } from './helpers/host-fit';

// Narrow or low windows use one column (question, picture, answers). The picture and the tiles must give way to the window height,
// both while the question is open and in the answer summary.
for (const viewport of [{ width: 900, height: 700 }, { width: 1100, height: 900 }, { width: 768, height: 1024 }, { width: 1024, height: 600 }, { width: 800, height: 600 }, { width: 1000, height: 800 }]) {
  test(`one-column Host with a picture does not scroll, question and summary (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const questions = pictureQuestions(false, 2);
    const { host, close } = await startFitGame(browser, viewport, questions);
    for (let i = 0; i < questions.length; i++) {
      await expect(host.locator('.host-question-image')).toBeVisible();
      await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
      await host.waitForTimeout(150);
      const open = await pageOverflow(host);
      expect.soft(open, `${questions[i].id}: question scrolls by ${open}px`).toBeLessThanOrEqual(1);
      await host.getByRole('button', { name: /End question/ }).click();
      await expect(host.locator('.host-summary-body')).toBeVisible();
      await host.waitForTimeout(300);
      const summary = await pageOverflow(host);
      expect.soft(summary, `${questions[i].id}: summary scrolls by ${summary}px`).toBeLessThanOrEqual(1);
      if (i === questions.length - 1) break;
      await host.getByRole('button', { name: /Next question/ }).click();
    }
    await close();
  });
}
