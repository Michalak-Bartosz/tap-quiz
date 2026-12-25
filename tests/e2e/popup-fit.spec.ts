import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { halfMinute, openSetup } from './helpers/room';

/** The browser's own text size, which every rem follows while the screen stays as it is. */
async function largeText(page: Page, fontSize: number) {
  const session = await page.context().newCDPSession(page);
  await session.send('Page.enable');
  await session.send('Page.setFontSizes', { fontSizes: { standard: fontSize } });
}

test.use({ hasTouch: true, isMobile: true });

// A touch screen's options are taller than a mouse's: a list opened upwards must still end above its button.
for (const [fontSize, width, height] of [[16, 320, 568], [24, 320, 568]] as const) {
  test(`a list opened from the foot of the screen stands above its button (${fontSize}px letters)`, async ({ context, browserName }) => {
    test.skip(fontSize !== 16 && browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
    const page = await openSetup(context, halfMinute('2 + 2?'), { rules: null });
    if (fontSize !== 16) await largeText(page, fontSize);
    await page.setViewportSize({ width, height });
    await page.locator('.room-advanced > summary').click();
    const triggers = page.locator('.select-trigger:visible:enabled');
    await expect(triggers.first()).toBeVisible();
    for (const trigger of await triggers.all()) {
      await trigger.evaluate((element) => element.scrollIntoView({ block: 'end' }));
      await trigger.click();
      const menu = page.getByRole('listbox');
      await expect.poll(async () => {
        const list = (await menu.boundingBox())!;
        const button = (await trigger.boundingBox())!;
        return list.y >= 0 && list.y + list.height <= button.y;
      }).toBe(true);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
    }
  });
}

test('a long explanation stays on a phone held sideways with large letters', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The default font size is set through the Chrome DevTools Protocol.');
  await useEnglish(page);
  await largeText(page, 24);
  await page.setViewportSize({ width: 780, height: 360 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const tips = page.getByRole('dialog').locator('.info-tip:visible');
  await expect(tips.first()).toBeVisible();
  for (const tip of await tips.all()) {
    await tip.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await tip.click();
    const bubble = page.getByRole('tooltip');
    await expect.poll(async () => {
      const box = await bubble.boundingBox();
      return !!box && box.y >= 0 && box.y + box.height <= 360;
    }).toBe(true);
    await tip.click();
    await page.mouse.move(0, 0);
    await tip.blur();
    await expect(bubble).toHaveCount(0);
  }
});
