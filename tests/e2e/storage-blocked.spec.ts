import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mockDemoMedia } from './fixtures';
import { createRoom, openPhone } from './helpers/room';
import { stubYouTube } from './helpers/youtube';

// Blocked site data (privacy settings, some in-app browsers) or a full quota must not blank the app: Practice, a Host
// room and a joining Player all work, just without persistence.
const BLOCKED = () => {
  const deny = () => { throw new DOMException('denied', 'SecurityError'); };
  Object.defineProperty(window, 'localStorage', { configurable: true, get: deny });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, get: deny });
};
const FULL = () => {
  Storage.prototype.setItem = function setItem() { throw new DOMException('full', 'QuotaExceededError'); };
};

async function practiceAndRoom(context: BrowserContext) {
  const errors: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.quiz-card').first()).toBeVisible();
  await page.locator('.quiz-card').first().getByRole('button', { name: /Practice/ }).first().click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.answer-board .answer-option').first()).toBeVisible();
  await page.locator('.answer-board .answer-option').first().click();
  await expect(page.locator('.practice-feedback')).toBeVisible();
  await page.goto('/');
  await page.locator('.quiz-card').first().locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  const link = await createRoom(page);
  return { page, link, errors };
}

async function playerJoins(context: BrowserContext, link: string): Promise<Page> {
  const phone = await openPhone(context, link, 'Ola', { viewport: null });
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 15_000 });
  return phone;
}

for (const [name, init] of [['blocked storage', BLOCKED], ['full storage', FULL]] as const) {
  test(`the app keeps working with ${name}: Practice, Host room and a joining Player`, async ({ browser }) => {
    const context = await browser.newContext();
    await context.addInitScript(init);
    // The first library card is a demo: its media would come from Wikimedia and YouTube, whose own scripts are not ours to test.
    await mockDemoMedia(context);
    await stubYouTube(context);
    const { page, link, errors } = await practiceAndRoom(context);
    await playerJoins(context, link);
    await page.bringToFront();
    await expect(page.getByRole('button', { name: 'Remove player' })).toHaveCount(1, { timeout: 10_000 });
    expect(errors, 'no uncaught exceptions').toEqual([]);
    await context.close();
  });
}
