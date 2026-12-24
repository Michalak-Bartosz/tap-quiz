import { expect, test, type BrowserContext } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

async function startRoom(context: BrowserContext, teams: boolean) {
  await seedQuiz(context, [
    { id: 'q1', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 },
    { id: 'q2', text: 'How many minutes?', kind: 'SLIDER', options: [], correctOptionIndex: 0, slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 }, delivery: 'single', single: { pick: 'rotate' }, timeLimit: 30 },
  ], { title: 'Result quiz' });
  const host = await openQuiz(context, 'Result quiz');
  if (teams) await host.locator('.radio-card').nth(1).click();
  const link = await createRoom(host);
  return { host, link };
}

for (const teams of [false, true]) {
  test(`${teams ? 'team' : 'solo'} round result shows the correct answer to a Player who did not answer`, async ({ context }) => {
    const { host, link } = await startRoom(context, teams);
    const ola = await joinPhone(context, link, 'Ola', { team: teams ? 0 : undefined });
    const kuba = await joinPhone(context, link, 'Kuba', { team: teams ? 1 : undefined });
    await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await host.getByRole('button', { name: /End question/ }).click();
    // The Host's tab names the round result, not the question.
    await expect(host).toHaveTitle(/Round results/);
    for (const phone of [ola, kuba]) {
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
      await expect(phone.locator('.result-page')).toContainText('No answer submitted');
      await expect(phone.locator('.result-page .correct-answer', { hasText: '4' })).toHaveCount(1);
      await expect(phone.getByText('CORRECT ANSWER')).toHaveCount(1);
    }
    await host.getByRole('button', { name: /Next/ }).click();
    // Question 2 is asked of one Player (single delivery); everybody sees the key after it ends.
    await expect(host).toHaveTitle(/Question/);
    await host.getByRole('button', { name: /End question/ }).click({ timeout: 15_000 });
    for (const phone of [ola, kuba]) {
      await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
      await expect(phone.locator('.result-page .correct-answer', { hasText: '15' })).toHaveCount(1);
      await expect(phone.getByText('CORRECT ANSWER')).toHaveCount(1);
    }
  });
}

// The tallest result there is: a team game, a correct answer with a speed bonus and a streak, in the longer of the languages.
// 331 and 340 px are what a mobile browser leaves of a 375 or 390 px high screen.
for (const locale of ['en', 'pl']) test(`a phone held sideways shows the whole round result without scrolling (${locale})`, async ({ context }) => {
  const questions = ['q1', 'q2'].map((id) => ({ id, text: 'Pick four?', options: ['The number three', 'The number four', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }));
  await seedQuiz(context, questions, { title: 'Result quiz', rules: null });
  const { host, link } = await startRoom(context, true);
  const ola = await joinPhone(context, link, 'Ola', { team: 0 });
  const bob = await joinPhone(context, link, 'Bob', { team: 1 });
  if (locale === 'pl') for (const phone of [ola, bob]) await phone.getByRole('button', { name: /Polski/ }).click();
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const round of [1, 2]) {
    await ola.locator('.answer-option').nth(1).click();
    await bob.locator('.answer-option').nth(0).click();
    if (round === 1) await host.getByRole('button', { name: /Next question/ }).click();
  }
  await expect(ola.locator('.result-momentum .streak-chip')).toBeVisible();
  for (const phone of [ola, bob]) {
    await expect(phone.locator('.result-page')).toBeVisible();
    for (const size of [{ width: 640, height: 331 }, { width: 667, height: 331 }, { width: 740, height: 360 }, { width: 844, height: 340 }]) {
      await phone.setViewportSize(size);
      await expect.poll(() => phone.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${size.width}x${size.height}` }).toBeLessThanOrEqual(1);
      await expect(phone.locator('.result-details')).toBeInViewport({ ratio: 1 });
      await expect(phone.locator('.result-details > :last-child')).toBeInViewport({ ratio: 1 });
    }
  }
});
