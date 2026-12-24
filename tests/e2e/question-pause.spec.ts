import { expect, test, type BrowserContext } from '@playwright/test';
import { halfMinute, joinPhone, leaveHostPage, openRoom } from './helpers/room';

async function room(context: BrowserContext) {
  const { host, link } = await openRoom(context, halfMinute('2 + 2?'), { title: 'Pause quiz' });
  const phone = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  return { host, phone };
}

test('the Host can pause a question: the clock stands, answers wait, and resuming keeps the time left', async ({ context }) => {
  const { host, phone } = await room(context);
  await host.bringToFront();
  await host.getByRole('button', { name: 'Pause' }).click();
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(phone.locator('.answer-status')).toContainText('PAUSED', { timeout: 10_000 });
  const frozen = await host.locator('.timer-orb > span').textContent();
  await host.waitForTimeout(2500);
  await expect(host.locator('.timer-orb > span')).toHaveText(frozen ?? '');
  // The phone's tiles are locked while paused.
  await expect(phone.locator('.answer-option').first()).toBeDisabled();

  await host.getByRole('button', { name: 'Resume' }).click();
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(phone.locator('.answer-status')).not.toContainText('PAUSED', { timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 1');
  const resumed = Number(await host.locator('.timer-orb > span').textContent());
  expect(resumed).toBeGreaterThanOrEqual(Number(frozen) - 2);

  // The P key does the same as the button.
  await host.keyboard.press('p');
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
  await host.keyboard.press('p');
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();

  // A dialog over the screen owns the keyboard: P must not pause the question behind it.
  await host.getByRole('button', { name: /Close Room/ }).click();
  await expect(host.getByRole('alertdialog')).toBeVisible();
  await host.keyboard.press('p');
  await host.getByRole('button', { name: /Cancel|Keep/ }).click();
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();

  // A key held down repeats: the pause must not flip with every repeat.
  await host.keyboard.down('p');
  await host.keyboard.down('p');
  await host.keyboard.up('p');
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('a phone or tablet Host that leaves the app pauses the question; a computer goes on', async ({ context }) => {
  const { host, phone } = await room(context);
  await leaveHostPage(host, 'fine');
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
  await leaveHostPage(host, 'coarse');
  await expect(host.getByRole('button', { name: 'Resume' }).first()).toBeVisible();
  await expect(phone.locator('.answer-status')).toContainText('PAUSED');
});

test('the phone that only watches says the question is paused', async ({ context }) => {
  const { host, link } = await openRoom(context, halfMinute('2 + 2?'), { title: 'Pause quiz', rules: { turn: 'single', autoEndWhenAllAnswered: false } });
  const ola = await joinPhone(context, link, 'Ola');
  const ben = await joinPhone(context, link, 'Ben');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible();
  await expect(ben.locator('.answering-page')).toBeVisible();
  // One of the two is asked, the other watches.
  await expect.poll(async () => await ola.locator('.watching-card').count() + await ben.locator('.watching-card').count()).toBe(1);
  const watching = (await ola.locator('.watching-card').count() ? ola : ben).locator('.watching-card');
  await expect(watching).toContainText('main screen');

  await host.getByRole('button', { name: 'Pause' }).click();
  await expect(watching).toContainText('PAUSED');
  await host.getByRole('button', { name: 'Resume' }).click();
  await expect(watching).toContainText('main screen');
});
