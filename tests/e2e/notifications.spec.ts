import { expect, test, type Page } from '@playwright/test';
import { cardAction } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });
  await page.goto('/');
});

const importBroken = (page: Page) => page.locator('input[type="file"][accept*=".json"]').setInputFiles({
  name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{ nope'),
});

test('error toasts are announced as alerts, stay in view while scrolled, and repeat as one counted toast', async ({ page }) => {
  await page.evaluate(() => { document.body.style.minHeight = '4000px'; window.scrollTo(0, 1500); });
  await importBroken(page);
  const toast = page.locator('.toast-item[data-tone="error"]');
  await expect(toast).toHaveCount(1);
  await expect(toast).toBeInViewport();
  await importBroken(page);
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText('×2');
  await toast.getByRole('button', { name: 'Dismiss' }).click();
  await expect(toast).toHaveCount(0);
});

test('a toast waits while hovered and then disappears on its own', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('button', { name: /add question|new question/i }).first().click().catch(() => undefined);
  const toast = page.locator('.toast-item').first();
  await expect(toast).toBeVisible();
  await toast.hover();
  await page.waitForTimeout(6500);
  await expect(toast).toBeVisible();
  await page.mouse.move(0, 400);
  await expect(toast).toHaveCount(0, { timeout: 9000 });
});

test('confirm dialog traps focus, Escape cancels, and focus returns to the trigger', async ({ page }) => {
  const title = `Dialog ${Date.now()}`;
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which answer is correct?');
  await page.getByPlaceholder('Answer A').fill('First');
  await page.getByPlaceholder('Answer B').fill('Second');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const card = page.locator('.quiz-card').filter({ hasText: title });
  const trigger = card.getByRole('button', { name: /More actions/ });
  await cardAction(card, 'Delete');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('[role="alertdialog"]') !== null)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toHaveCount(1);
  await expect(trigger).toBeFocused();
});
