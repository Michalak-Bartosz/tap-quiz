import { expect, test } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, pictureQuestions, startFitGame } from './helpers/host-fit';

// Regression: a question with a picture made the Host page scroll even though the answers had room: the picture's height reserve was ~20px short of the real page chrome, and four stacked tiles did not shrink with the window height.
// The game is played once and the window is resized at every question (the rules are CSS), instead of one game per size.
for (const sizes of [fitSizes('1280x720,1366x768', true), fitSizes('1920x1080,3840x2160')]) test(`a question with a picture and answers fits the Host screen without scrolling (${sizes.map((size) => `${size.width}x${size.height}`).join(', ')})`, async ({ browser }) => {
  test.setTimeout(60_000);
  const questions = pictureQuestions(true);
  const { host, close } = await startFitGame(browser, sizes[0], questions);
  for (let i = 0; i < questions.length; i++) {
    await expect(host.locator('.host-question-image')).toBeVisible();
    await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
    await expectFitsAtEverySize(host, sizes, questions[i], 'question');
    if (i === questions.length - 1) break;
    await host.getByRole('button', { name: /End question/ }).click();
    await host.getByRole('button', { name: /Next question/ }).click();
  }
  await close();
});
