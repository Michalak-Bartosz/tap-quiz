import { expect, test, type BrowserContext } from '@playwright/test';

async function startRoom(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'edge-quiz',
      quiz: { title: 'Edge quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Edge quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

test('a link with a capitalised Room id still reaches the Host', async ({ context }) => {
  const { link } = await startRoom(context);
  const upper = link.replace(/join=([0-9a-f-]+)/, (_, id: string) => `join=${id.toUpperCase()}`);
  expect(upper).not.toBe(link);
  const phone = await context.newPage();
  await phone.goto(upper);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

test('a Player who dropped in the lobby can rejoin under the same name', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const first = await context.newPage();
  await first.goto(link);
  await first.getByLabel('Your name').fill('Ola');
  await first.getByRole('button', { name: /Join/ }).click();
  await expect(first.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await first.close();
  await expect(host.locator('.player-chip, .roster-player, .lobby-player').filter({ hasText: 'Ola' }).first()).toBeVisible();

  // The saved session is gone (cleared storage, other browser): the name alone brings the Player back.
  await host.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:'))
    .forEach((key) => localStorage.removeItem(key)));
  const second = await context.newPage();
  await second.goto(link);
  await second.getByLabel('Your name').fill('Ola');
  await second.getByRole('button', { name: /Join/ }).click();
  await expect(second.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

test('a removed Player gets a code field and can rejoin with the room link', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Bob');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Remove player: Bob/ }).click();
  await expect(phone.getByText('The Host removed you from this Room.')).toBeVisible();
  await expect(phone.getByRole('button', { name: /Join Room/ })).toBeDisabled();
  await phone.getByLabel(/Room code or invitation link/).fill(link);
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});
