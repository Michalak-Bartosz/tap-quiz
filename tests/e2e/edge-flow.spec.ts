import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove } from './helpers/room';

async function startRoom(context: BrowserContext, questions: number, openDoor = false) {
  await context.addInitScript(({ count, open }) => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, ...(open ? { lockJoinAfterStart: false } : {}) }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'edge-quiz',
      quiz: { title: 'Edge quiz', description: '', questions: Array.from({ length: count }, (_, index) => q(`Question ${index + 1}?`)) },
    }]));
  }, { count: questions, open: openDoor });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Edge quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function join(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting, .answering-page, .result-page')).toBeVisible({ timeout: 15_000 });
  return phone;
}

test('a one-question quiz goes straight from the question to the podium', async ({ context }) => {
  const { host, link } = await startRoom(context, 1);
  const ola = await join(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.getByText('You got it')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toContainText('Ola', { timeout: 10_000 });
});

test('every Player removed mid-question: the Host can still end it and finish the game', async ({ context }) => {
  const { host, link } = await startRoom(context, 2);
  const ola = await join(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await askToRemove(host, 'Ola');
  await host.getByRole('button', { name: /Remove|Kick/ }).last().click();
  await expect(host.getByRole('button', { name: /player options/ })).toHaveCount(0, { timeout: 10_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /Next question/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card, .podium-empty, .host-podium').first()).toBeVisible({ timeout: 10_000 });
});

test('a Player who joins between questions plays the next one and is ranked', async ({ context }) => {
  const { host, link } = await startRoom(context, 2, true);
  const ola = await join(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  const kuba = await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(kuba.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await kuba.locator('.answer-option').nth(1).click();
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(kuba.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(kuba.getByText('You got it')).toBeVisible();
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toContainText('Ola', { timeout: 10_000 });
  await expect(host.locator('.podium-card.place-2')).toContainText('Kuba');
});
