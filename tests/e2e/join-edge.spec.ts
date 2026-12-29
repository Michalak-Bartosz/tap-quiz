import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove, createRoom, halfMinute, joinPhone, openPhone, openSetup } from './helpers/room';

async function startRoom(context: BrowserContext, configure?: (host: Page) => Promise<void>) {
  const host = await openSetup(context, halfMinute('2 + 2?', '1 + 3?'), { title: 'Edge quiz', rules: null });
  await configure?.(host);
  return { host, link: await createRoom(host) };
}

test('a link with a capitalised Room id still reaches the Host', async ({ context }) => {
  const { link } = await startRoom(context);
  const upper = link.replace(/join=([0-9a-f-]+)/, (_, id: string) => `join=${id.toUpperCase()}`);
  expect(upper).not.toBe(link);
  await joinPhone(context, upper, 'Ola', { viewport: null });
});

test('a Player who dropped in the lobby can rejoin under the same name', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const first = await joinPhone(context, link, 'Ola', { viewport: null });
  await first.close();
  await expect(host.locator('.player-chip, .roster-player, .lobby-player').filter({ hasText: 'Ola' }).first()).toBeVisible();

  // The saved session is gone (cleared storage, other browser): the name alone brings the Player back.
  await host.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:'))
    .forEach((key) => localStorage.removeItem(key)));
  await joinPhone(context, link, 'Ola', { viewport: null });
});

test('a removed Player gets a code field and can rejoin with the room link', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinPhone(context, link, 'Bob', { viewport: null });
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
    const phone = await openPhone(context, link, name, { viewport: null });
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
  await joinPhone(context, link, 'Ola', { viewport: null });

  const phone = await context.newPage();
  await phone.goto('./');
  await phone.evaluate(() => {
    Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:')).forEach((key) => localStorage.removeItem(key));
  });
  await phone.getByRole('button', { name: 'Join a game' }).click();
  await phone.getByLabel(/^Invitation link/).fill(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.getByRole('alert')).toContainText('already in this Room', { timeout: 10_000 });
  // The invitation is still known: no link is asked for, and another one can be pasted.
  await expect(phone.getByLabel(/^Invitation link/)).toHaveCount(0);
  await expect(phone.getByRole('button', { name: 'Paste a different link' })).toBeVisible();
  await phone.getByLabel('Your name').fill('Ala');
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

for (const [name, leave] of [
  ['the Cancel button', (page: Page) => page.getByRole('button', { name: 'Cancel' }).click()],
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
  const first = await joinPhone(context, link, 'Ola', { viewport: null });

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

test('a removed Player who joins again during the same question has not answered it yet', async ({ context }) => {
  // A Room that lets people in during the game.
  const host = await openSetup(context, halfMinute('2 + 2?', '1 + 3?'), { title: 'Edge quiz', rules: { lockJoinAfterStart: false } });
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'Bob', { viewport: null });
  await joinPhone(context, link, 'Ann', { viewport: null });
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText(/1 (of|\/) ?2/);
  await askToRemove(host, 'Bob');
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();
  await expect(phone.getByText('The Host removed you from this Room.')).toBeVisible();
  await phone.getByLabel(/Invitation link/).fill(link);
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.waitForTimeout(1500);
  await expect(host.locator('.stage-progress')).toHaveText(/0 (of|\/) ?2/);
  await expect(phone.locator('.answer-option[aria-pressed="true"]')).toHaveCount(0);
});

test('a team picked over a connection that silently died connects again instead of joining forever', async ({ context }) => {
  const { host, link } = await startRoom(context, async (host) => { await host.locator('.radio-card').nth(1).click(); });
  const phone = await openPhone(context, link, 'Ann', { viewport: null });
  const pickTeam = async () => {
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').first().click();
    await phone.getByRole('button', { name: /Join/ }).click();
  };
  await expect(phone.getByRole('button', { name: /Choose your team/ })).toBeVisible();
  // The Host's network blips while the Player is choosing: the phone's end of the link still looks open.
  type Net = { __tapquizMockNet: Array<{ drop: () => void; restore: () => void }> };
  await host.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.drop()));
  await pickTeam();
  await host.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  // No reply: the phone asks again on a new connection, and the Host asks for the team once more.
  await expect(phone.locator('.team-picker button')).toContainText('Choose your team', { timeout: 20_000 });
  await pickTeam();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

test('a phone waiting for approval notices its connection silently died and asks again', async ({ context }) => {
  const { host, link } = await startRoom(context, async (host) => {
    await host.locator('.room-advanced > summary').click();
    await host.getByLabel('Approve each Player manually').check();
  });
  const phone = await openPhone(context, link, 'Ann', { viewport: null });
  const approve = host.locator('.pending-join').getByRole('button', { name: 'Accept' });
  await expect(approve).toHaveCount(1);
  // The Host's network blips: it forgets the request, while the phone's end of the link still looks open.
  type Net = { __tapquizMockNet: Array<{ drop: () => void; restore: () => void }> };
  await host.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.drop()));
  await expect(approve).toHaveCount(0);
  await host.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(approve).toHaveCount(1, { timeout: 40_000 });
  await approve.click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

for (const [when, lockJoinAfterStart, questions] of [['the game starts', true, 2], ['the last question is scored', false, 1]] as const) {
  test(`a request still waiting for approval is refused once ${when}`, async ({ context }) => {
    const host = await openSetup(context, halfMinute('2 + 2?', '1 + 3?').slice(0, questions), { rules: { manualApproval: true, lockJoinAfterStart } });
    const link = await createRoom(host);
    const phone = await openPhone(context, link, 'Ola');
    await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible();
    const late = await openPhone(context, link, 'Ela');
    await expect(host.locator('.pending-joins')).toContainText('Ela');
    await host.getByRole('button', { name: /Start game/ }).click();
    if (!lockJoinAfterStart) {
      await expect(host.locator('.pending-joins')).toContainText('Ela');
      // The only Player's answer ends the question by itself; a click on "End question" would race that.
      await phone.locator('.answer-board button').first().click();
    }
    await expect(late.getByText('This Room has already started.')).toBeVisible();
    await expect(host.locator('.pending-joins')).toHaveCount(0);
  });
}

test('a second tab takes over a request waiting for approval, and the first one says so and stops', async ({ context }) => {
  const host = await openSetup(context, halfMinute('2 + 2?'), { rules: { manualApproval: true } });
  const link = await createRoom(host);
  const first = await openPhone(context, link, 'Ola');
  await expect(host.locator('.pending-join')).toHaveCount(1);
  const second = await openPhone(context, link, 'Ola');
  await expect(first.getByRole('alert')).toHaveText('Your request to join now waits in another tab.');
  await expect(first.getByRole('button', { name: 'Join Room' })).toBeEnabled();
  await expect(host.locator('.pending-join')).toHaveCount(1);
  await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
  await expect(second.locator('.player-waiting')).toBeVisible();
  await expect(host.locator('.roster-player')).toHaveCount(1);
});

test('closing the Room tells a phone that waits for approval, and the Room stays closed', async ({ context }) => {
  const host = await openSetup(context, halfMinute('2 + 2?'), { rules: { manualApproval: true } });
  const phone = await openPhone(context, await createRoom(host), 'Ola');
  await expect(host.locator('.pending-join')).toHaveCount(1);
  await host.getByRole('button', { name: 'Close Room' }).click();
  await expect(phone.getByRole('alert')).toHaveText('The Host has closed this Room.');
  // The phone dropping its connection must not save the closed Room back.
  await host.reload();
  await expect(host.getByRole('heading', { name: 'Your quiz library' })).toBeVisible();
  await expect(host.getByText('You have a Room in progress')).toHaveCount(0);
});

test('closing the Room tells a phone that is choosing a team', async ({ context }) => {
  const host = await openSetup(context, halfMinute('2 + 2?'));
  await host.locator('.radio-card').nth(1).click();
  const phone = await openPhone(context, await createRoom(host), 'Ela');
  await expect(phone.getByRole('button', { name: /Choose your team/ })).toBeVisible();
  await host.getByRole('button', { name: 'Close Room' }).click();
  await expect(phone.getByRole('alert')).toHaveText('The Host has closed this Room.');
  await expect(phone.getByRole('button', { name: /Choose your team/ })).toHaveCount(0);
});
