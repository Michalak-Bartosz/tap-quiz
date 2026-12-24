import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';

/* The editor in a short window: nothing lies under the save bar for good, and a dialog scrolls instead of overlapping itself. */

async function newQuiz(page: Page) {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
}

for (const viewport of [{ width: 900, height: 600 }, { width: 1280, height: 720 }]) {
  test(`the question list and the preview end above the save bar (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await newQuiz(page);
    for (let added = 0; added < 8; added += 1) await page.locator('.add-split .add-main').click();
    // Stuck at the top of the window, the columns have their full height.
    await page.locator('.studio-sidebar').evaluate((column) => window.scrollTo(0, column.getBoundingClientRect().top + window.scrollY - 14));
    const bar = (await page.locator('.studio-footer').boundingBox())!;
    for (const column of ['.studio-sidebar', '.studio-preview']) {
      const box = await page.locator(column).boundingBox();
      if (box) expect(box.y + box.height, column).toBeLessThanOrEqual(bar.y + 1);
    }
    // The last control of the list is scrolled into view and takes the pointer.
    const last = page.locator('.studio-sidebar').getByRole('button').last();
    await last.scrollIntoViewIfNeeded();
    await last.click({ trial: true, timeout: 3000 });
  });
}

// The last one is a tall picture on an upright phone, which used to push the buttons out of sight.
for (const { width, height, tall } of [{ width: 900, height: 600 }, { width: 667, height: 375 }, { width: 320, height: 568 }, { width: 390, height: 664, tall: true }]) {
  test(`the parts of the crop dialog do not overlap (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await newQuiz(page);
    await page.getByRole('button', { name: 'Add media' }).click();
    const picture = await page.evaluate((size) => {
      const canvas = Object.assign(document.createElement('canvas'), size);
      canvas.getContext('2d')!.fillRect(0, 0, 320, 240);
      return canvas.toDataURL('image/png').split(',')[1]!;
    }, tall ? { width: 400, height: 800 } : { width: 640, height: 480 });
    await page.locator('.file-button input[accept^="image/png"]').first().setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
    await page.getByRole('button', { name: 'Crop & resize' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.crop-viewport img')).toBeVisible();
    // The parts shown: a short window leaves the hint out.
    const parts = await dialog.evaluate((card) => [...card.children].filter((part) => part.getClientRects().length).map((part) => {
      const { top, bottom } = part.getBoundingClientRect();
      return { part: part.className || part.tagName, top, bottom };
    }));
    for (const [index, part] of parts.slice(1).entries()) expect(part.top, `${part.part} below ${parts[index]!.part}`).toBeGreaterThanOrEqual(parts[index]!.bottom - 0.5);
    // All of it at once: nothing to scroll for, the title and the buttons included.
    expect(await dialog.evaluate((card) => card.scrollHeight - card.clientHeight)).toBeLessThanOrEqual(0);
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test('the keys keep the chosen question type in sight in a menu that has to scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await newQuiz(page);
  await page.locator('.add-more').focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu).toBeFocused();
  for (const key of ['End', 'ArrowDown', 'ArrowUp', 'Home']) {
    await page.keyboard.press(key);
    await expect.poll(() => menu.evaluate((list) => {
      const item = document.getElementById(list.getAttribute('aria-activedescendant')!)!.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      return item.top >= box.top && item.bottom <= box.bottom;
    }), key).toBe(true);
  }
});
