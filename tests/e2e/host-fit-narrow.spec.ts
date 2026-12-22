import { expect, test } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, pictureQuestions, startFitGame } from './helpers/host-fit';

// Narrow or low windows use one column (question, picture, answers). The picture and the tiles must give way to the window height,
// both while the question is open and in the answer summary. One game, the window is resized at every state.
for (const sizes of [fitSizes('900x700,1100x900,768x1024', false), fitSizes('1024x600,800x600,1000x800', false)]) test(`one-column Host with a picture does not scroll, question and summary (${sizes.map((size) => `${size.width}x${size.height}`).join(', ')})`, async ({ browser }) => {
  test.setTimeout(60_000);
  const questions = pictureQuestions(false, 2);
  const { host, close } = await startFitGame(browser, sizes[0], questions);
  for (let i = 0; i < questions.length; i++) {
    await expect(host.locator('.host-question-image')).toBeVisible();
    await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
    await expectFitsAtEverySize(host, sizes, questions[i], 'question');
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.host-summary-body')).toBeVisible();
    await expectFitsAtEverySize(host, sizes, questions[i], 'summary');
    if (i === questions.length - 1) break;
    await host.getByRole('button', { name: /Next question/ }).click();
  }
  await close();
});
