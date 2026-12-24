import { expect, test, type BrowserContext } from '@playwright/test';
import { createRoom, halfMinute, openPhone, openQuiz, openSetup, seedQuiz } from './helpers/room';

async function startRoom(context: BrowserContext, lateJoin = false) {
  const host = await openSetup(context, halfMinute('2 + 2?', '1 + 3?'), { title: 'Edge player quiz' });
  if (lateJoin) {
    await host.locator('.room-advanced > summary').click();
    await host.getByLabel('Lock joining after the game starts').uncheck();
  }
  return { host, link: await createRoom(host) };
}

test('a Player joining during a question gets the question and can answer it', async ({ context }) => {
  const { host, link } = await startRoom(context, true);
  const ola = await openPhone(context, link, 'Ola');
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

  const late = await openPhone(context, link, 'Latecomer');
  await expect(late.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(late.locator('.answer-option')).toHaveCount(4);
  await late.locator('.answer-option').nth(1).click();
  await expect(late.locator('.answer-option.is-selected')).toHaveCount(1);
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 10_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(late.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(late.getByText('You got it')).toBeVisible();
});

test('a kicked Player sees a clear removed message and can go back to the join form', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await openPhone(context, link, 'Kuba');
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: 'Remove player' }).click();
  await expect(phone.getByRole('alert')).toContainText('The Host removed you from this Room.', { timeout: 10_000 });
  await expect(phone.locator('.join-page')).toBeVisible();
  await expect(phone.getByLabel('Your name')).toBeVisible();
  await expect(phone.getByRole('button', { name: /Join/ })).toBeVisible();
  await expect(phone.locator('.player-waiting, .answering-page')).toHaveCount(0);
});

test('double-tapping an answer registers exactly one answer', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await openPhone(context, link, 'Ola');
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).dblclick();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  await expect(phone.locator('.answer-option').nth(1)).toHaveClass(/is-selected/);
  await expect(phone.locator('.answering-page')).toBeVisible();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});

test('Player fields are at least 16px on touch devices so iOS does not zoom on focus', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 } });
  await context.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false })));
  const page = await context.newPage();
  await page.goto('/?join=ABCDEFGH');
  const size = await page.getByLabel('Your name').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);
  await context.close();
});

test('a long unbroken word in an ordering item does not widen the phone page', async ({ context }) => {
  const order = { id: 'o', text: 'Put these in order', kind: 'ORDERING', correctOptionIndex: 0, timeLimit: 30, options: ['Pneumonoultramicroscopicsilicovolcanoconiosis', 'Two', 'Three'] };
  await seedQuiz(context, [order], { title: 'Wide quiz', rules: null });
  const host = await openQuiz(context, 'Wide quiz');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Wide', { viewport: { width: 320, height: 568 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.order-answer')).toBeVisible({ timeout: 10_000 });
  const widths = await phone.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  // The long item is tappable (not covered by the slots) and lands in the first slot.
  await phone.locator('.order-pool button', { hasText: 'Pneumono' }).click();
  await expect(phone.locator('.order-slot-item')).toHaveCount(1);
});

test('a long answer on the result screen does not widen the phone page', async ({ context }) => {
  const pick = { id: 'o', text: 'Pick the right one', correctOptionIndex: 0, timeLimit: 30, options: ['Pneumonoultramicroscopicsilicovolcanoconiosis', 'Two'] };
  await seedQuiz(context, [pick], { title: 'Wide result' });
  const host = await openQuiz(context, 'Wide result');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Wide', { viewport: { width: 320, height: 568 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  const widths = await phone.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
});

test('the answer status line wraps a long typed answer on a 320px phone', async ({ context }) => {
  const typed = { id: 't', text: 'Type the word', kind: 'TEXT', options: [], acceptedAnswers: ['word'], correctOptionIndex: 0, timeLimit: 30 };
  await seedQuiz(context, [typed], { title: 'Wide text', rules: null });
  const host = await openQuiz(context, 'Wide text');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Wide', { viewport: { width: 320, height: 568 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.text-answer-input').fill('Pneumonoultramicroscopicsilicovolcanoconiosis');
  await phone.locator('.text-answer button').click();
  const status = phone.locator('.answer-status');
  await expect(status).toContainText('Pneumono');
  const fits = await status.evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
});

test('choice answer tiles expose their pressed state to screen readers', async ({ context }) => {
  await seedQuiz(context, [{ id: 'c', text: 'Pick one', options: ['A1', 'B1'], correctOptionIndex: 0, timeLimit: 30 }], { title: 'Pressed tiles', rules: null });
  const host = await openQuiz(context, 'Pressed tiles');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answer-option').first()).toHaveAttribute('aria-pressed', 'false');
  await phone.locator('.answer-option').first().click();
  await expect(phone.locator('.answer-option').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(phone.locator('.answer-option').nth(1)).toHaveAttribute('aria-pressed', 'false');
});

test('an unsent text draft warns in the last seconds and the warning goes away once it is sent', async ({ context }) => {
  const typed = { id: 't', text: 'Type the word', kind: 'TEXT', options: [], acceptedAnswers: ['word'], correctOptionIndex: 0, timeLimit: 15 };
  await seedQuiz(context, [typed], { title: 'Unsent warning', rules: null });
  const host = await openQuiz(context, 'Unsent warning');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.text-answer-input')).toBeVisible({ timeout: 10_000 });
  // No draft, no warning, even with little time left.
  await phone.waitForTimeout(11_000);
  await expect(phone.locator('.text-answer-warning')).toHaveCount(0);
  await phone.locator('.text-answer-input').fill('wor');
  const warning = phone.getByRole('alert').filter({ hasText: 'Not sent yet' });
  await expect(warning).toBeVisible({ timeout: 3_000 });
  await expect(phone.locator('.text-answer-input')).toHaveClass(/is-unsent-warning/);
  await phone.getByRole('button', { name: 'Send answer' }).click();
  await expect(warning).toHaveCount(0);
});

test('a Player removed while their phone was offline comes back to the join form, not to a dead lobby', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await openPhone(context, link, 'Kuba');
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  type MockNet = { __tapquizMockNet?: Array<{ drop: () => void; restore: () => void }> };
  await phone.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.drop()));
  await host.getByRole('button', { name: 'Remove player' }).click();
  await phone.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.restore()));
  await expect(phone.locator('.join-page')).toBeVisible({ timeout: 30_000 });
  await expect(phone.getByRole('alert').first()).toContainText('This player session has expired.');
  await expect(phone.locator('.player-waiting')).toHaveCount(0);
});
