import { expect, test } from '@playwright/test';

// GitHub Pages serves 404.html for every unknown address; the page must look like the app and lead back to the start.
for (const [locale, heading, button] of [['pl', 'Nie ma takiej strony', 'Wróć do TapQuiz'], ['en', 'This page is not here', 'Back to TapQuiz']] as const) {
  test(`404 page speaks the saved language and links back to the start (${locale})`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: value, theme: 'dark' })), locale);
    await page.goto('404.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    await page.getByRole('link', { name: button }).click();
    await expect(page.locator('.app-shell')).toBeVisible();
  });
}
