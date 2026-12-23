import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
});

test('Escape closes an open list inside the AI helper first, then the helper, and focus returns to its button', async ({ page }) => {
  const opener = page.locator('.add-ai');
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Write questions with an AI' });
  await expect(dialog).toBeVisible();
  await dialog.locator('.select-trigger').first().click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('the shortcut list keeps Tab inside and gives the focus back', async ({ page }) => {
  const opener = page.getByRole('button', { name: 'Keyboard shortcuts' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeFocused();
  const close = dialog.getByRole('button', { name: 'Close' });
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect(close).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('Escape and Tab still work after a click on the text of a dialog', async ({ page }) => {
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await shortcuts.getByRole('heading').click();
  await page.keyboard.press('Escape');
  await expect(shortcuts).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Lost focus');
  await page.getByRole('button', { name: /Back to library/ }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.getByRole('heading').click();
  await page.keyboard.press('Tab');
  await expect(confirm.getByRole('button').first()).toBeFocused();
  await confirm.getByRole('heading').click();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
});
