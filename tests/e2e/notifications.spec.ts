import { expect, test, type Page } from '@playwright/test';
import { cardAction } from './fixtures';
import { useEnglish } from './helpers/app';

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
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
  await cardAction(page.locator('.quiz-card').first(), 'Duplicate');
  const toast = page.locator('.toast-item').filter({ hasText: 'Quiz duplicated.' });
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

// The bar on the toast's side and on top of a dialog is what tells a failure and a destructive choice apart at a glance.
test('toasts and dialogs keep the colour of their tone on the edge', async ({ page }) => {
  const token = (name: string) => page.evaluate((property) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${property})`;
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);
  await cardAction(page.locator('.quiz-card').first(), 'Duplicate');
  await expect(page.locator('.toast-item[data-tone="success"]')).toHaveCSS('border-left-color', await token('--success'));
  await importBroken(page);
  await expect(page.locator('.toast-item[data-tone="error"]')).toHaveCSS('border-left-color', await token('--danger'));
  await cardAction(page.locator('.quiz-card').filter({ hasText: /copy/i }).first(), 'Delete');
  await expect(page.getByRole('alertdialog')).toHaveCSS('border-top-color', await token('--danger'));
});
