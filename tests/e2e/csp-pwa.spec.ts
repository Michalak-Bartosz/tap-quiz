import { expect, test } from '@playwright/test';

// Działa na buildzie produkcyjnym (vite preview), bo tylko on ma nagłówek CSP bez 'unsafe-eval'.
// Biblioteka, która sięga po eval / new Function, zgłasza wtedy securitypolicyviolation.
test('the production build triggers no CSP violations while using the app', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`);
    });
  });
  const consoleMessages: string[] = [];
  page.on('console', (message) => consoleMessages.push(message.text()));

  await page.goto('./');
  await expect(page.locator('.app-shell')).toBeVisible();
  // Przejdź przez główne ekrany: każdy ładuje własny kod i schematy.
  for (const link of await page.locator('nav a, .app-shell a[href^="/tap-quiz/"]').all()) {
    if (await link.isVisible()) {
      await link.click();
      await page.waitForLoadState('networkidle');
    }
  }
  await page.goto('./');

  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(consoleMessages.filter((text) => /Content Security Policy|unsafe-eval/i.test(text))).toEqual([]);
});
