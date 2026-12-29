import { expect, test } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { joinPhone, openRoom } from './helpers/room';

test('the browser Back button returns to the library instead of leaving the app', async ({ page }) => {
  await page.goto('./');
  await page.locator('.quiz-card.selected .quiz-launch').click();
  await expect(page.getByRole('heading', { name: 'Make it your kind of game.' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Pick a quiz. Make it a moment.' })).toBeVisible();
  expect(page.url()).toContain('/tap-quiz/');
});

test('Back inside a live Room is absorbed with a hint', async ({ page }) => {
  await page.goto('./');
  await page.locator('.quiz-card.selected .quiz-launch').click();
  await page.getByRole('button', { name: /Create Room/i }).first().click();
  await expect(page.getByRole('heading', { name: 'Bring your people in.' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Bring your people in.' })).toBeVisible();
  // The hint names the button that really exists on the Host screen.
  await expect(page.getByText('Use “Close Room” to leave the game.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close Room' })).toBeVisible();
});

test('Back closes an open list or menu first, not what it stands on', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  // On a phone the list of questions is a tab of the editor.
  await expect(page.locator('.editor-studio')).toBeVisible();
  const list = page.locator('.studio-tabs .tab-list');
  if (await list.isVisible()) await list.click();
  await page.locator('.add-more').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.locator('.add-more')).toBeFocused();

  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.locator('.select-trigger').first().click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.editor-studio')).toBeVisible();
});

test('after a closed Room, a Back in the library does not bring its invitation back', async ({ context }) => {
  await useEnglish(context);
  const { host, link } = await openRoom(context);
  // The phone had the app open before it followed the link.
  const phone = await joinPhone(context, link, 'Ola', { before: (tab) => tab.goto('./') });
  await host.getByRole('button', { name: 'Close Room' }).click();
  await host.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await phone.getByRole('button', { name: 'Back to library' }).click();
  await phone.goBack();
  await expect(phone).not.toHaveURL(/join=/);
  await phone.getByRole('button', { name: 'Join a game' }).click();
  await expect(phone.getByLabel(/^Invitation link/)).toBeVisible();
});
