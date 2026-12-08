import { expect, test } from '@playwright/test';

test('serves a valid manifest and registers a service worker', async ({ page }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/tap-quiz/manifest.webmanifest');
  const manifest = await (await page.request.get(href!)).json();
  expect(manifest.short_name).toBe('TapQuiz');
  for (const icon of manifest.icons) {
    const res = await page.request.get(new URL(icon.src, page.url()).toString());
    expect(res.ok(), icon.src).toBe(true);
  }
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/tap-quiz\/$/);
});

test('opens the app shell and library offline', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // First load is not yet controlled; reload once so the worker serves the page.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.brand')).toBeVisible();
  await expect(page.locator('.app-shell')).toBeVisible();
  await context.setOffline(false);
});

test('the service worker leaves llms.txt and the documentation to the network', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  const response = await page.goto('llms.txt');
  expect(response?.headers()['content-type']).toContain('text/plain');
  await expect(page.locator('body')).toContainText('TapQuiz');
  await expect(page.locator('.app-shell')).toHaveCount(0);
});
