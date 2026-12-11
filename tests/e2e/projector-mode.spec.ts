import { expect, test } from '@playwright/test';

test('projector mode is a per-device Host setting, off the Host screens and independent of the theme', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_seeded')) return;
    localStorage.setItem('tapquiz_seeded', '1');
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'dark', hapticsEnabled: false, soundEnabled: false }));
  });
  await page.goto('/');
  const html = page.locator('html');
  // The library has no projector toggle: it is a Host-display setting.
  await expect(page.locator('.projector-toggle')).toHaveCount(0);
  await page.locator('.quiz-card').first().locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  const toggle = page.getByRole('button', { name: 'Projector mode' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(html).not.toHaveAttribute('data-projector', 'on');
  const fsBase = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs-base').trim());
  expect(await fsBase()).toBe('1rem');
  await toggle.click();
  await expect(html).toHaveAttribute('data-projector', 'on');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(await fsBase()).toBe('1.25rem');
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('tapquiz_settings_v1') ?? '{}')).projectorMode).toBe(true);
  // Switching the theme keeps projector mode and stays high contrast.
  await page.locator('.theme-toggle').click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-projector', 'on');
});
