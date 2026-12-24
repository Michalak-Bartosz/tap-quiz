import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { createRoom, joinPhone, openQuiz, question, seedQuiz } from './helpers/room';

test.use({ hasTouch: true, isMobile: true });

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A 360px phone whose reader chose 20px letters: the page holds 18rem. */
async function largeText(page: Page, width = 360) {
  const session = await page.context().newCDPSession(page);
  await session.send('Page.enable');
  await page.setViewportSize({ width, height: 780 });
  await session.send('Page.setFontSizes', { fontSizes: { standard: 20 } });
}

// The reader's own default font size scales every rem, so 390px of a phone holds less than the 20rem the page once insisted on.
for (const width of [390, 360]) test(`a ${width}px phone with a larger default font does not scroll sideways`, async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  await largeText(page, width);
  await useEnglish(page);
  await page.goto('./');
  await expect(page.locator('html')).toHaveCSS('font-size', '20px');
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await expect(page.getByLabel('Quiz title')).toBeVisible();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  // The picture and clip cards sit side by side where there is room, and never push the form wider than the screen.
  await page.getByRole('button', { name: 'Add media' }).click();
  await expect(page.locator('.media-grid')).toBeVisible();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  // A short notice keeps its close button beside its words.
  await page.getByRole('button', { name: 'Save quiz' }).click();
  const toast = page.locator('.toast-item').first();
  await expect(toast).toBeVisible();
  const [words, close] = await Promise.all([toast.locator('.toast-message').boundingBox(), toast.locator('.toast-close').boundingBox()]);
  expect(close!.y).toBeLessThan(words!.y + words!.height);
});

test('the Host screens fit a 360px phone with a larger default font', async ({ context, browserName }) => {
  test.skip(browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  await seedQuiz(context, [question('2 + 2?')]);
  const host = await openQuiz(context, 'Room quiz', (page) => largeText(page));
  const link = await createRoom(host);
  await joinPhone(context, link, 'Ola');
  await host.locator('.lobby-start .button-primary').click();
  await host.getByRole('button', { name: 'End question' }).click();
  await expect(host.locator('.room-heading h1')).toBeVisible();
  await expect.poll(() => overflow(host)).toBeLessThanOrEqual(0);
  // A second visit to Setup offers the Room that is still open.
  const again = await openQuiz(context, 'Room quiz', (page) => largeText(page));
  await expect(again.locator('.setup-saved-room')).toBeVisible();
  await expect.poll(() => overflow(again)).toBeLessThanOrEqual(0);
});

// Polish has the longest word of the welcome heading, which the banner used to cut off.
for (const width of [375, 360, 320]) test(`the Polish welcome heading is whole on a ${width}px phone with a larger default font`, async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  await largeText(page, width);
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.goto('./');
  const heading = page.locator('.welcome-row h1');
  await expect(heading).toContainText('wspomnienia');
  await expect.poll(() => heading.evaluate((element) => {
    const banner = element.closest('.welcome-row')!;
    const words = document.createRange();
    words.selectNodeContents(element);
    return Math.round(words.getBoundingClientRect().right - (banner.getBoundingClientRect().right - parseFloat(getComputedStyle(banner).paddingRight)));
  })).toBeLessThanOrEqual(0);
});
