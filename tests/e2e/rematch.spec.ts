import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

test('"Play again" brings the same Players back to the lobby with fresh scores', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const kuba = await joinPhone(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await expect(host.locator('.podium-page')).toBeVisible();
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.final-standing-row.is-you')).toContainText('Ola');

  await host.getByRole('button', { name: 'Play again' }).click();
  await expect(host.getByRole('button', { name: /Start game/ })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  for (const phone of [ola, kuba]) await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.answering-page')).toContainText('0 pts');
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-stats')).toContainText('#1 of 2', { timeout: 10_000 });
  await expect(ola.locator('.result-stats')).not.toContainText('2,0');
});
