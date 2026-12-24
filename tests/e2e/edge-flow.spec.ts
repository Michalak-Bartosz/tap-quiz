import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove, openPhone, openRoom, question } from './helpers/room';

function startRoom(context: BrowserContext, questions: number, openDoor = false) {
  const list = Array.from({ length: questions }, (_, index) => question(`Question ${index + 1}?`));
  return openRoom(context, list, { title: 'Edge quiz', rules: { autoEndWhenAllAnswered: false, ...(openDoor ? { lockJoinAfterStart: false } : {}) } });
}

/** Joins a Room that may already be playing, so the phone can land on any of the game screens. */
async function join(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await openPhone(context, link, name);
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
