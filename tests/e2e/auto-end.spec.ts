import { expect, test, type BrowserContext } from '@playwright/test';
import { askToRemove, joinPhone, openRoom, question } from './helpers/room';

function startRoom(context: BrowserContext, autoEnd?: boolean) {
  return openRoom(context, [question('2 + 2?'), question('1 + 3?')], { title: 'Auto quiz', rules: autoEnd === false ? { autoEndWhenAllAnswered: false } : null });
}

test('the question ends by itself once every connected Player has answered', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPhone(context, link, 'Ola');
  const kuba = await joinPhone(context, link, 'Kuba');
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
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Kuba');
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
  const ola = await joinPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await host.waitForTimeout(1500);
  await expect(ola.locator('.result-page')).toHaveCount(0);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
});
