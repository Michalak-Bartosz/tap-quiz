import { expect, test, type Page } from '@playwright/test';
import { TALL_PHONE, createRoom, joinPhone, openPhone, openQuiz, openSetup, question } from './helpers/room';

const drop = (page: Page) => page.evaluate(() => (window as unknown as { __tapquizMockNet: Array<{ drop: () => void }> }).__tapquizMockNet.forEach((net) => net.drop()));
const restore = (page: Page) => page.evaluate(() => (window as unknown as { __tapquizMockNet: Array<{ restore: () => void }> }).__tapquizMockNet.forEach((net) => net.restore()));

test('a Room that cannot start offline says why and can be hosted again', async ({ context }) => {
  const host = await openSetup(context);
  // The chunk with the connection code is already there: only the network is gone.
  await host.getByRole('button', { name: /Create Room/ }).hover();
  await host.waitForLoadState('networkidle');
  await context.setOffline(true);
  await host.getByRole('button', { name: /Create Room/ }).click();
  const alert = host.getByRole('alert').filter({ hasText: /offline|internet|network/i });
  await expect(alert).toBeVisible();
  // The Host does not come back by itself, so the message must not promise it.
  await expect(alert).toContainText('try again');
  await context.setOffline(false);
  await host.getByRole('button', { name: /again|retry/i }).first().click();
  await expect(host.getByRole('textbox', { name: 'Your room link' })).toBeVisible();
});

test('the Setup screen offers a Room left in another visit, to take back or to close', async ({ context }) => {
  const host = await openSetup(context);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.close();
  const again = await openQuiz(context, 'Room quiz');
  await expect(again.getByRole('heading', { name: 'Finish the last game first.' })).toBeVisible();
  await expect(again.getByRole('button', { name: /Create Room/ })).toHaveCount(0);
  await again.getByRole('button', { name: /Resume Room/ }).click();
  await expect(again.getByRole('textbox', { name: 'Your room link' })).toHaveValue(link);
  await expect(again.locator('.roster-player').filter({ hasText: 'Ann' })).toHaveCount(1);
  await again.close();

  const third = await openQuiz(context, 'Room quiz');
  // Ann is in the saved Room: one tap on "Close Room" asks first, and "Cancel" keeps the Room.
  const confirm = third.getByRole('alertdialog');
  await third.getByRole('button', { name: /Close Room/ }).click();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(third.getByRole('button', { name: /Resume Room/ })).toBeVisible();
  expect(await third.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).not.toBeNull();
  await third.getByRole('button', { name: /Close Room/ }).click();
  await confirm.getByRole('button', { name: /Close Room/ }).click();
  await expect(third.getByRole('button', { name: /Create Room/ })).toBeVisible();
  await expect.poll(() => third.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).toBeNull();
  await ann.close();
});

test('a Room closed after a reload, without resuming it, tells its phones', async ({ context }) => {
  test.slow();
  const host = await openSetup(context);
  const ann = await joinPhone(context, await createRoom(host), 'Ann', { viewport: TALL_PHONE });
  await host.close();
  const again = await openQuiz(context, 'Room quiz');
  await again.getByRole('button', { name: /Close Room/ }).click();
  await again.getByRole('alertdialog').getByRole('button', { name: /Close Room/ }).click();
  await expect(again.getByRole('button', { name: /Create Room/ })).toBeVisible();
  await expect(ann.getByRole('heading', { name: 'Game over.' })).toBeVisible({ timeout: 45_000 });
});

test('the judge phone says it is reconnecting and comes back on its own', async ({ context }) => {
  const host = await openSetup(context, [question('Name the river', { kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer', parts: [{ id: 'name', label: 'Name', value: 'Vistula' }] })]);
  await createRoom(host);
  const judgeLink = await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue();
  const judge = await context.newPage();
  await judge.goto(judgeLink);
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live');
  await drop(judge);
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'reconnecting');
  await restore(judge);
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 20_000 });

  // The invitation can be copied for the judge; without a clipboard it is left selected.
  await host.bringToFront();
  await host.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
  await host.getByRole('button', { name: 'Copy judge link' }).click();
  await expect.poll(() => host.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value)).toBe(judgeLink);
  await host.evaluate(() => { navigator.clipboard.writeText = () => Promise.resolve(); });
  await host.getByRole('button', { name: 'Copy judge link' }).click();
  await expect(host.getByRole('button', { name: 'Copied!' })).toBeVisible();

  // A link with a damaged key never connects and says so.
  const broken = await context.newPage();
  await broken.goto(judgeLink.replace(/key=.*/, 'key=short'));
  await expect(broken.locator('.judge-page')).toHaveAttribute('data-status', 'invalid');

  // A closed Room is said so, instead of a link that reconnects for ever.
  await host.bringToFront();
  await host.getByRole('button', { name: 'Close Room' }).click();
  await judge.bringToFront();
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'ended');
  await expect(judge.getByRole('alert')).toContainText('closed this Room');
});

test('a phone that lost the Room locks every kind of answer until it is back', async ({ context }) => {
  const host = await openSetup(context, [
    question('Order', { kind: 'ORDERING', options: ['a', 'b', 'c'], correctOptionIndex: 0 }),
  ]);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ann.bringToFront();
  await expect(ann.locator('.answering-page')).toBeVisible();
  const items = ann.locator('.order-pool button');
  for (const name of ['a', 'b', 'c']) await items.filter({ hasText: name }).click();
  const send = ann.getByRole('button', { name: /Send/ });
  await drop(ann);
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await restore(ann);
  await expect(send).not.toHaveAttribute('aria-disabled', 'true', { timeout: 20_000 });
  await send.click();
  await host.bringToFront();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 1');
});

test('a phone says when the Host cannot be reached, and when the Room is closed', async ({ context }) => {
  const host = await openSetup(context);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });

  // A Host that does not answer: the join gives up and says so.
  await host.evaluate(() => (window as unknown as { __tapquizMockNet: Array<{ blackhole: () => void }> }).__tapquizMockNet.forEach((net) => net.blackhole()));
  const late = await openPhone(context, link, 'Ben', { viewport: null });
  await expect(late.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await expect(late.getByRole('button', { name: /Join/ })).toBeEnabled();
  await restore(host);
  await late.getByRole('button', { name: /Join/ }).click();
  await expect(late.locator('.player-waiting')).toBeVisible({ timeout: 20_000 });

  await host.bringToFront();
  await host.getByRole('button', { name: 'Close Room' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await ann.bringToFront();
  await expect(ann.locator('.join-page')).toBeVisible();
  await expect(ann.getByRole('alert')).toContainText(/Host/);
});

test('a game that ended early keeps its podium on the phone when the Room is closed from the last result', async ({ context }) => {
  // The point goal is reached on the first of two questions, so the podium comes before the last question.
  const host = await openSetup(context, [question('2 + 2?'), question('1 + 3?')], { rules: { autoEndWhenAllAnswered: false, targetScore: 500 } });
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ann.bringToFront();
  await ann.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 1');
  await host.bringToFront();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ann.getByRole('button', { name: /See the podium/ })).toBeVisible();

  await host.getByRole('button', { name: 'Close Room' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await ann.bringToFront();
  await expect(ann.locator('.player-podium')).toBeVisible();
  await expect(ann.locator('.final-standings')).toContainText('Ann');
  await ann.reload();
  await expect(ann.locator('.player-podium')).toBeVisible();
});

test('a quiz title of one very long word does not widen a phone with a Room to go back to', async ({ context }) => {
  const title = 'Floccinaucinihilipilification'.repeat(2);
  const host = await openSetup(context, [question('2 + 2?')], { title });
  await createRoom(host);
  await host.close();
  const again = await context.newPage();
  await again.setViewportSize({ width: 320, height: 568 });
  await again.goto('./');
  await expect(again.locator('.resume-banner')).toContainText(title);
  expect(await again.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
