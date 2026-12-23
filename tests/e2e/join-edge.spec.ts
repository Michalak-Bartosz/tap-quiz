import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function startRoom(context: BrowserContext, configure?: (host: Page) => Promise<void>) {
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
  await configure?.(host);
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
  await phone.getByLabel(/Invitation link/).fill(link);
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

test('a team chosen while others join stays chosen, and the name typed last is the one kept', async ({ context }) => {
  const { link } = await startRoom(context, async (host) => { await host.locator('.radio-card').nth(1).click(); });
  const join = async (name: string) => {
    const phone = await context.newPage();
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').first().click();
    return phone;
  };
  const enter = async (phone: Page) => {
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  };
  await enter(await join('Ann'));
  const late = await join('Ben');
  await late.getByLabel('Your name').fill('Benny');
  // The first team grows to two while this Player still has it selected: bigger teams are allowed, so the choice stays.
  await enter(await join('Cat'));
  await expect(late.getByRole('option')).toHaveCount(0);
  await expect(late.locator('.team-picker button')).toContainText('(2)');
  await enter(late);
  await expect.poll(() => late.evaluate(() => JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? '{}').nickname)).toBe('Benny');
});

test('a refused name after a pasted link asks for another name, not for the link again', async ({ context }) => {
  const { link } = await startRoom(context);
  const first = await context.newPage();
  await first.goto(link);
  await first.getByLabel('Your name').fill('Ola');
  await first.getByRole('button', { name: /Join/ }).click();
  await expect(first.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  const phone = await context.newPage();
  await phone.goto('./');
  await phone.evaluate(() => {
    Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:')).forEach((key) => localStorage.removeItem(key));
  });
  await phone.getByRole('button', { name: 'More ways to add a quiz' }).click();
  await phone.getByRole('menuitem', { name: 'Join with an invitation link' }).click();
  await phone.getByLabel(/^Invitation link/).fill(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.getByRole('alert')).toContainText('already in this Room', { timeout: 10_000 });
  await expect(phone.getByText('Invitation link detected. Just enter your name.')).toBeVisible();
  await phone.getByLabel('Your name').fill('Ala');
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

for (const [name, leave] of [
  ['the Back link', (page: Page) => page.getByRole('button', { name: 'Back to library' }).click()],
  ['the browser Back button', (page: Page) => page.goBack()],
] as const) {
  test(`a connection attempt can be given up with ${name}`, async ({ context }) => {
    const { host, link } = await startRoom(context);
    const phone = await context.newPage();
    // The wrong key: the Host cannot read the request and never answers.
    await phone.goto(link.replace(/key=[^&]{8}/, 'key=AAAAAAAA'));
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.getByRole('button', { name: /Joining/ })).toBeVisible();
    await leave(phone);
    await expect(phone.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
    await expect.poll(() => phone.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
    // Nothing keeps trying behind the library.
    await phone.waitForTimeout(10_000);
    await expect(phone.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
    await host.close();
  });
}

test('a duplicated phone tab takes the seat, and the first one waits to be asked to take it back', async ({ context }) => {
  const { link } = await startRoom(context);
  const first = await context.newPage();
  await first.goto(link);
  await first.getByLabel('Your name').fill('Ola');
  await first.getByRole('button', { name: /Join/ }).click();
  await expect(first.locator('.player-waiting')).toBeVisible();

  // What the browser's "Duplicate tab" does: the new page starts with a copy of this tab's session storage.
  const [second] = await Promise.all([context.waitForEvent('page'), first.evaluate(() => { window.open(location.href); })]);
  await expect(second.locator('.player-waiting')).toBeVisible();
  await expect(first.getByRole('button', { name: 'Play in this tab' }).first()).toBeVisible();
  await expect(first.locator('.player-connection-status')).toContainText('open in another tab');
  await expect(second.locator('.player-connection-status')).toHaveAttribute('data-status', 'connected');

  await first.getByRole('button', { name: 'Play in this tab' }).first().click();
  await expect(first.locator('.player-connection-status')).toHaveAttribute('data-status', 'connected');
  await expect(second.locator('.player-connection-status')).toHaveAttribute('data-status', 'replaced');
});
