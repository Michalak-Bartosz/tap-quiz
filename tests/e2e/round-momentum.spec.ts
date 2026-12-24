import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, question, seedQuiz } from './helpers/room';

test('the result shows the gap to the next place, a streak and who moved', async ({ context }) => {
  const questions = ['a', 'b', 'c'].map((id) => question(`Pick four ${id}?`, { id, timeLimit: 30 }));
  await seedQuiz(context, questions, { title: 'Momentum quiz' });
  const host = await openQuiz(context, 'Momentum quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const kuba = await joinPhone(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();

  // Question 1: only Kuba is right. Question 2: both are right, so Kuba has a streak of two.
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await kuba.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-page')).toContainText(/behind Kuba/, { timeout: 10_000 });
  await expect(kuba.locator('.result-page')).toContainText(/Leading by/);
  await expect(kuba.locator('.streak-chip')).toHaveCount(0);

  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(kuba.locator('.streak-chip')).toContainText('2', { timeout: 10_000 });
  await expect(ola.locator('.streak-chip')).toHaveCount(0);
  // Nobody changed places: the movement arrow stays out of the way.
  await expect(kuba.locator('.rank-move')).toHaveCount(0);
});
