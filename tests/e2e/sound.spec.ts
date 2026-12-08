import { expect, test } from '@playwright/test';

test('the sound toggle mutes audio and the choice is remembered', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('.sound-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tapquiz_settings_v1') ?? '{}').soundEnabled)).toBe(false);
});
