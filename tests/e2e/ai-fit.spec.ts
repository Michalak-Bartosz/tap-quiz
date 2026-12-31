import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';

/** A reply long enough to push anything under it off a short screen. */
const reply = JSON.stringify({ title: 'Capitals', questions: Array.from({ length: 12 }, (_, i) => ({
  id: `q${i + 1}`, text: `Capital number ${i + 1}?`, options: ['Oslo', 'Rome', 'Paris', 'Riga'], correctOptionIndex: 0,
})) }, null, 2);

/** On screen and not under something else. */
const reachable = (page: Page, name: string) => expect.poll(() => page.getByRole('button', { name, exact: true }).first().evaluate((button) => {
  const box = button.getBoundingClientRect();
  return box.bottom <= innerHeight && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
})).toBe(true);

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
});

/** What a browser window leaves on a 1366x768 and a 1280x720 laptop. */
for (const size of [{ width: 1366, height: 650 }, { width: 1280, height: 620 }]) {
  test(`the AI helper's main buttons are on screen in a ${size.width}x${size.height} window`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await expect(page.getByRole('textbox', { name: 'Your prompt' })).toBeVisible();
    await reachable(page, 'Copy prompt');
    await page.getByRole('button', { name: 'I have the answer' }).first().click();
    await page.locator('textarea.ai-paste').fill(reply);
    await expect(page.locator('.ai-ready')).toBeInViewport({ ratio: 1 });
    await reachable(page, 'Use in the editor');
    // A reply with something to fix keeps the button that asks for the fix on screen too.
    await page.locator('textarea.ai-paste').fill(reply.replace('"correctOptionIndex": 0', '"correctOptionIndex": 9'));
    await reachable(page, 'Copy fix request');
  });
}

test('a music quiz with a dead link keeps the button that asks for a working one on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.route('https://www.youtube.com/oembed**', (route) => route.request().url().includes('aaaaaaaaaaa')
    ? route.fulfill({ status: 404, body: '' })
    : route.fulfill({ json: { title: 'A song' } }));
  const songs = JSON.stringify({ title: 'Songs', questions: Array.from({ length: 12 }, (_, i) => ({
    id: `q${i + 1}`, text: `Which song is number ${i + 1}?`, options: ['One', 'Two'], correctOptionIndex: 0,
    audioSourceType: 'youtube', youtubeVideoId: i === 2 ? 'aaaaaaaaaaa' : `bbbbbbbbb${String(i).padStart(2, '0')}`,
  })) }, null, 2);
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByRole('button', { name: 'I have the answer' }).first().click();
  await page.locator('textarea.ai-paste').fill(songs);
  await expect(page.locator('.ai-media')).toContainText('Links that do not work: 1 of 12.');
  await reachable(page, 'Copy fix request');
});

test('on a phone a checked reply leaves its summary and the button that uses it on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByRole('button', { name: 'I have the answer' }).first().click();
  await page.locator('textarea.ai-paste').fill(reply);
  await expect(page.locator('.ai-ready')).toBeInViewport({ ratio: 1 });
  await reachable(page, 'Use in the editor');
});
