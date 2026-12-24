import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createRoom, halfMinute, joinPhone, openQuiz, seedQuiz } from './helpers/room';

async function room(context: BrowserContext, options: object, phoneClockSkewMs = 0) {
  const questions = halfMinute('2 + 2?', '3 + 3?');
  await seedQuiz(context, questions, { title: 'Ready quiz', rules: { getReady: true, ...options } });
  const host = await openQuiz(context, 'Ready quiz');
  const link = await createRoom(host);
  const skewClock = async (phone: Page) => {
    if (phoneClockSkewMs) {
      await phone.addInitScript((skew) => {
        const real = Date.now.bind(Date);
        const clock = window as unknown as { __skew: number };
        clock.__skew = skew;
        Date.now = () => real() + clock.__skew;
      }, phoneClockSkewMs);
    }
  };
  const phone = await joinPhone(context, link, 'Ola', { before: skewClock });
  await host.bringToFront();
  return { host, phone };
}

test('a 3-2-1 runs on the Host and the phone before the question opens, and answers wait for it', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.get-ready')).toBeVisible();
  await expect(host.locator('.get-ready-count')).toHaveText(/^[123]$/);
  await expect(phone.locator('.get-ready')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?', { timeout: 10_000 });
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-status')).toContainText('sent', { ignoreCase: true });
});

test('with the countdown switched off the question opens at once', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?');
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.get-ready')).toHaveCount(0);
});

test('a phone whose clock runs ahead never gets stuck on "Get ready" when the countdown is off', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false }, 250);
  // The phone measured the Host's clock while it ran ahead; now its own clock drifts back, so its idea of the Host's time lags a little.
  await phone.evaluate(() => { (window as unknown as { __skew: number }).__skew = 100; });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answer-option').first()).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
});
