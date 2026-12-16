import { expect, test } from '@playwright/test';

test('the browser Back button returns to the library instead of leaving the app', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Set up a Room/i }).first().click();
  await expect(page.getByRole('heading', { name: 'Make it your kind of game.' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Pick a quiz. Make it a moment.' })).toBeVisible();
  expect(page.url()).toContain('/tap-quiz/');
});

test('Back inside a live Room is absorbed with a hint', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Set up a Room/i }).first().click();
  await page.getByRole('button', { name: /Create Room/i }).first().click();
  await expect(page.getByRole('heading', { name: 'Bring your people in.' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Bring your people in.' })).toBeVisible();
  // The hint names the button that really exists on the Host screen.
  await expect(page.getByText('Use “Close Room” to leave the game.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close Room' })).toBeVisible();
});
