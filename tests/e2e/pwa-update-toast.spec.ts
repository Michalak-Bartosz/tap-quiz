import { expect, test } from '@playwright/test';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };

// A waiting service worker offers a reload toast; it must stay away during a Practice question and come back after.
test('the new-version toast waits for the question to end and shows up in the library', async ({ browser }) => {
  // A private copy of the production build, so the next version can be "deployed" by editing its sw.js.
  const root = mkdtempSync(join(tmpdir(), 'tapquiz-dist-'));
  cpSync('dist', root, { recursive: true });
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0].replace(/^\/tap-quiz\/?/, '')));
    let file = join(root, path);
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    res.end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/tap-quiz/`;
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: 'allow' });
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Pick A', options: ['A', 'B', 'C'], correctOptionIndex: 0, timeLimit: 60 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'u', quiz: { title: 'Update quiz', description: '', questions: [question] } }]));
  });
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  appendFileSync(join(root, 'sw.js'), '\n// next version\n');
  const toast = page.getByText('A new version of TapQuiz is ready.');
  await page.locator('.quiz-card').filter({ hasText: 'Update quiz' }).getByRole('button', { name: /Practice/ }).first().click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.answer-board')).toBeVisible();
  // The update is found while the question is open: no toast over the answers.
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true);
  await page.waitForTimeout(500);
  await expect(toast).toHaveCount(0);
  // Answering ends the question; the toast appears on the next screen.
  await page.locator('.answer-board .answer-option').first().click();
  await expect(toast).toBeVisible();
  // "Reload" hands over to the new version and opens the page again.
  await page.evaluate(() => { (window as unknown as { before: boolean }).before = true; });
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { before?: boolean }).before ?? false).catch(() => true)).toBe(false);
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(false);
  await expect(toast).toHaveCount(0);
  await context.close();
  server.close();
});
