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

for (const viewport of [{ width: 900, height: 600 }, { width: 667, height: 375 }, { width: 320, height: 568 }]) {
  test(`the parts of the crop dialog do not overlap (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await newQuiz(page);
    await page.getByRole('button', { name: 'Add media' }).click();
    const picture = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
      canvas.getContext('2d')!.fillRect(0, 0, 320, 240);
      return canvas.toDataURL('image/png').split(',')[1]!;
    });
    await page.locator('.file-button input[accept^="image/png"]').first().setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') });
    await page.getByRole('button', { name: 'Crop & resize' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.crop-viewport img')).toBeVisible();
    const parts = await dialog.evaluate((card) => [...card.children].map((part) => {
      const { top, bottom } = part.getBoundingClientRect();
      return { part: part.className || part.tagName, top, bottom };
    }));
    for (const [index, part] of parts.slice(1).entries()) expect(part.top, `${part.part} below ${parts[index]!.part}`).toBeGreaterThanOrEqual(parts[index]!.bottom - 0.5);
    await dialog.getByRole('button', { name: 'Apply' }).click();
    await expect(dialog).toHaveCount(0);
  });
}
