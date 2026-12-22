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

test('the result shows the gap to the next place, a streak and who moved', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    const q = (id: string) => ({ id, text: `Pick four ${id}?`, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'momentum', quiz: { title: 'Momentum quiz', description: '', questions: [q('a'), q('b'), q('c')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Momentum quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPlayer(context, link, 'Ola');
  const kuba = await joinPlayer(context, link, 'Kuba');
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
