import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove } from './helpers/room';

async function startRoom(context: BrowserContext, autoEnd?: boolean) {
  await context.addInitScript((enabled) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    if (enabled === false) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'auto-quiz',
      quiz: { title: 'Auto quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  }, autoEnd);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Auto quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function joinPlayer(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('the question ends by itself once every connected Player has answered', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPlayer(context, link, 'Ola');
  const kuba = await joinPlayer(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 2', { timeout: 10_000 });
  // One Player is still thinking: the question stays open.
  await expect(host.getByRole('button', { name: /End question/ })).toBeVisible();
  await expect(ola.locator('.result-page')).toHaveCount(0);
  await expect(kuba.locator('.answering-page')).toBeVisible();
  await kuba.locator('.answer-option').nth(0).click();
  // A short visible pause comes first, so a last-moment change of mind is still possible.
  await expect(host.locator('.auto-end-note')).toBeVisible();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(kuba.locator('.result-page')).toBeVisible({ timeout: 10_000 });
});

test('removing the last Player who had not answered closes the question', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPlayer(context, link, 'Ola');
  await joinPlayer(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 2', { timeout: 10_000 });
  await askToRemove(host, 'Kuba');
  await host.getByRole('button', { name: /Remove|Kick/ }).last().click();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
});

test('with the option off the question waits for the timer or the Host', async ({ context }) => {
  const { host, link } = await startRoom(context, false);
  const ola = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await host.waitForTimeout(1500);
  await expect(ola.locator('.result-page')).toHaveCount(0);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
});
