import { expect, test } from '@playwright/test';
import { useEnglish } from './helpers/app';

test.use({ hasTouch: true, isMobile: true });

// The reader's own default font size scales every rem, so 390px of a phone holds less than the 20rem the page once insisted on.
for (const width of [390, 360]) test(`a ${width}px phone with a larger default font does not scroll sideways`, async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  const session = await page.context().newCDPSession(page);
  await session.send('Page.enable');
  await page.setViewportSize({ width, height: 780 });
  await session.send('Page.setFontSizes', { fontSizes: { standard: 20 } });
  await useEnglish(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('font-size', '20px');
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await expect.poll(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await expect(page.getByLabel('Quiz title')).toBeVisible();
  await expect.poll(overflow).toBeLessThanOrEqual(0);
});
