import { expect, test, type Locator, type Page } from '@playwright/test';
import { openMedia } from './fixtures';

// 8x4 solid PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
});

const kind = (page: Page, name: string) => page.getByRole('group', { name: 'Question type' }).getByRole('button', { name });
const delivery = (page: Page, name: string) => page.getByRole('group', { name: 'Who answers' }).getByRole('button', { name });
/** Tops of the buttons in a group, one entry per row. */
const rows = (group: Locator) => group.getByRole('button').evaluateAll((buttons) => {
  const counts = new Map<number, number>();
  for (const button of buttons) { const top = Math.round(button.getBoundingClientRect().top); counts.set(top, (counts.get(top) ?? 0) + 1); }
  return [...counts.values()];
});

for (const size of [{ width: 1366, height: 768 }, { width: 1366, height: 600 }, { width: 900, height: 700 }]) {
  test(`every question type in the menu can be seen and clicked at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.getByRole('button', { name: 'More question types' }).click();
    const items = page.getByRole('menuitem');
    await expect(items).toHaveCount(9);
    // Playwright scrolls a clipped item into view by itself, so ask what is really painted at its centre.
    const covered = await items.evaluateAll((nodes) => nodes.filter((node) => {
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !hit || !node.contains(hit);
    }).map((node) => node.textContent));
    expect(covered).toEqual([]);
  });
}

test('choosing another type does not flag its empty answers', async ({ page }) => {
  for (const name of ['Put in order', 'Short answer', 'Number slider', 'Spoken answer', 'True / False', 'Multiple choice']) {
    await kind(page, name).click();
    await expect(kind(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.field-error')).toHaveCount(0);
  }
});

test('an unfinished part of a spoken answer is reported next to the answers', async ({ page }) => {
  await kind(page, 'Spoken answer').click();
  await page.getByRole('button', { name: 'Artist', exact: true }).click();
  // Not while the author is only getting to it.
  await expect(page.locator('[id^="answers-errors"]')).toHaveCount(0);
  await page.locator('.question-editor textarea').first().click();
  await expect(page.locator('[id^="answers-errors"]')).toContainText('Every part of a spoken answer');
  await page.getByRole('textbox', { name: 'Correct answer 1' }).fill('Queen');
  await expect(page.locator('[id^="answers-errors"]')).toHaveCount(0);
});

test('the buzzer hint says how this type of question is answered', async ({ page }) => {
  await delivery(page, 'First to buzz in').click();
  await expect(page.locator('.delivery-panel')).toContainText('picks the answer on their phone');
  await kind(page, 'Short answer').click();
  await expect(page.locator('.delivery-panel')).toContainText('types the answer on their phone');
  await kind(page, 'Spoken answer').click();
  await expect(page.locator('.delivery-panel')).toContainText('answers aloud and you judge');
});

test('a YouTube address pasted as a media link moves to the YouTube source', async ({ page }) => {
  await page.route(/youtube\.com|ytimg\.com/, (route) => route.abort());
  await openMedia(page);
  const source = page.getByRole('group', { name: 'Audio/video source' });
  await source.getByRole('button', { name: 'Link' }).click();
  await page.getByLabel('Audio/video URL').fill('https://youtu.be/dQw4w9WgXcQ');
  await expect(source.getByRole('button', { name: 'YouTube' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel(/YouTube video/)).toHaveValue('dQw4w9WgXcQ');
});

test('the starting zoom stays usable and type and delivery rows stay even while the window narrows', async ({ page }) => {
  await openMedia(page);
  await page.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  const zoom = page.getByRole('slider', { name: /zoom/i });
  await expect(zoom).toBeVisible();
  for (const width of [1920, 1440, 1366, 1240, 1160, 1040, 960, 820, 760, 640, 500, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect((await zoom.boundingBox())!.width, `zoom at ${width}`).toBeGreaterThan(150);
    expect(new Set(await rows(page.getByRole('group', { name: 'Question type' }))).size, `types at ${width}`).toBe(1);
    expect(new Set(await rows(page.getByRole('group', { name: 'Who answers' }))).size, `delivery at ${width}`).toBe(1);
  }
  // The common laptop width has room for all three side by side.
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await rows(page.getByRole('group', { name: 'Who answers' }))).toEqual([3]);
});

test('the save bar keeps its status beside the buttons until a phone width', async ({ page }) => {
  const tops = async () => page.locator('.studio-footer').evaluate((bar) => {
    const middle = (selector: string) => { const box = bar.querySelector(selector)!.getBoundingClientRect(); return box.top + box.height / 2; };
    return Math.abs(middle('.schema-status') - middle('.button-primary'));
  });
  for (const width of [1366, 900, 720, 600]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await tops(), `at ${width}`).toBeLessThan(3);
  }
});

test('on the narrowest phone a long word wraps in the preview and the helper shows what its sections hold', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const word = 'Konstantynopolitańczykowianeczkaijejprzyjaciółka';
  await page.getByRole('textbox', { name: 'Your question' }).fill(word);
  await page.getByRole('textbox', { name: 'Answer A' }).fill(word);
  await page.getByRole('textbox', { name: 'Answer B' }).fill(word);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const frame = page.locator('.preview-frame');
  await expect(frame).toBeVisible();
  // What the frame hides to the side is text nobody can read.
  expect(await frame.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  const summaries = page.locator('.ai-fold > summary small');
  await expect(summaries.first()).toBeVisible();
  expect(await summaries.evaluateAll((all) => all.filter((small) => small.scrollWidth > small.clientWidth).map((small) => small.textContent))).toEqual([]);
});
