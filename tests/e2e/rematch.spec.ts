import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function joinPlayer(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('"Play again" brings the same Players back to the lobby with fresh scores', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'again', quiz: { title: 'Again quiz', description: '', questions: [
      { id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 },
    ] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Again quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPlayer(context, link, 'Ola');
  const kuba = await joinPlayer(context, link, 'Kuba');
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
