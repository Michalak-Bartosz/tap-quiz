import { expect, test } from '@playwright/test';

const settings = (locale: 'en' | 'pl') => JSON.stringify({ locale, theme: 'light', hapticsEnabled: false });

test('team names follow each device language', async ({ context }) => {
  // One context so the mock transport connects the pages; each page forces its own language at load.
  const host = await context.newPage();
  await host.addInitScript((value) => localStorage.setItem('tapquiz_settings_v1', value), settings('pl'));
  await host.goto('/');
  await host.locator('.quiz-card').first().locator('.quiz-select').click();
  await host.getByRole('button', { name: /Skonfiguruj pokój/ }).click();
  await host.locator('.radio-card').nth(1).click();
  await host.getByRole('button', { name: /Utwórz pokój/ }).click();
  const link = await host.getByRole('textbox').first().inputValue();

  const phone = await context.newPage();
  await phone.addInitScript((value) => localStorage.setItem('tapquiz_settings_v1', value), settings('en'));
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  // Both pages share one localStorage (the mock transport needs one context), and the Host rewrites its saved settings
  // whenever it mounts: choose the language on the phone itself instead of trusting what was stored at load.
  await phone.getByRole('button', { name: 'EN – English' }).click();
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await phone.getByRole('button', { name: /Choose your team/ }).click();
  await expect(phone.getByRole('listbox').getByRole('option').first()).toContainText('Teal Dolphins');
  await phone.getByRole('listbox').getByRole('option').first().click();
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.team-picker .select-value')).toHaveText('Teal Dolphins');

  await expect(host.locator('.team-tile h3').first()).toHaveText('Turkusowe Delfiny');
  await expect(host.locator('.team-tile h3').first()).not.toHaveText('Teal Dolphins');
});
