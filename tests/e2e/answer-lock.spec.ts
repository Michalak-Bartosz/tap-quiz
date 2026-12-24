import { expect, test, type BrowserContext } from '@playwright/test';
import { joinPhone, openRoom, question } from './helpers/room';

function startRoom(context: BrowserContext, lock: boolean) {
  return openRoom(context, [question('2 + 2?'), question('1 + 3?')], { title: 'Lock quiz', rules: { autoEndWhenAllAnswered: false, lockAnswerAfterFirstChoice: lock } });
}

test('with the lock on, the first answer stands and the phone says so', async ({ context }) => {
  const { host, link } = await startRoom(context, true);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await expect(ola.locator('.answer-status')).toContainText('LOCKED');
  await expect(ola.locator('.answer-status')).not.toContainText('TAP AGAIN TO CHANGE');
  await expect(ola.locator('.answer-option').nth(1)).toBeDisabled();
});

test('without the lock a Player can still change the answer', async ({ context }) => {
  const { host, link } = await startRoom(context, false);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await expect(ola.locator('.answer-option').nth(1)).toBeEnabled();
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.answer-option').nth(1)).toHaveAttribute('aria-pressed', 'true');
});

test('an answer that arrives after the question closed is called too late, in the language the phone has now', async ({ context }) => {
  const { host, link } = await startRoom(context, false);
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  // Switched after joining: what the connection says later must follow.
  await ola.locator('.language-option').filter({ hasText: /PL/ }).click();
  type Net = { __tapquizMockNet: Array<{ hold: () => void; release: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.hold()));
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.release()));
  await expect(ola.getByText(/Za późno: odpowiedź dotarła po czasie/)).toBeVisible();
});

test('an answer lost on a dead link is sent once the Host resumes, when the phone came back to a paused question', async ({ context }) => {
  const { host, link } = await openRoom(context, [question('2 + 2?', { timeLimit: 120 }), question('1 + 3?')], { title: 'Lock quiz' });
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

  type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.blackhole()));
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: 'Pause' }).click();
  await expect(ola.locator('.answer-status')).toContainText('answers are locked', { timeout: 30_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(ola.locator('.answer-status')).toContainText('PAUSED', { timeout: 25_000 });
  // The Host does not have it, so the phone must not show it as sent.
  await expect(ola.locator('.answer-option[aria-pressed="true"]')).toHaveCount(0);

  await host.getByRole('button', { name: 'Resume' }).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 1', { timeout: 10_000 });
  await expect(ola.locator('.answer-option').nth(1)).toHaveAttribute('aria-pressed', 'true');
});
