import { expect, test, type Page } from '@playwright/test';
import { cardAction, openMedia } from './fixtures';
import { useEnglish } from './helpers/app';
import { png, wav } from './helpers/media';

/** Work that ends after the author has moved on changes nothing, and leaving with work in hand asks first. */

/** Holds every request for `url` until the returned function is called, then answers it (or lets it through). */
async function hold(page: Page, url: string, answer?: { contentType: string; body: Buffer }) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  await page.route(url, async (route) => {
    await released;
    await (answer ? route.fulfill(answer) : route.continue());
  });
  return release;
}

const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });
const picture = (width: number, height: number) => Buffer.from(png(width, height).split(',')[1], 'base64');
const source = (page: Page, name: string) => page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name, exact: true });
const preview = (page: Page) => page.getByRole('img', { name: 'Question image preview' });
const discard = (page: Page) => page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });

async function newQuestion(page: Page) {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await openMedia(page);
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
});

test('a link still being checked does not replace the clip source picked meanwhile', async ({ page }) => {
  const release = await hold(page, 'https://media.test/slow.wav', { contentType: 'audio/wav', body: wav(1) });
  await newQuestion(page);
  const link = page.getByRole('textbox', { name: /Or paste a link/ });
  await link.fill('https://media.test/slow.wav');
  await link.press('Enter');
  await expect(page.getByText('Checking the link')).toBeVisible();
  await source(page, 'YouTube').click();
  release();
  await expect(page.getByText('Checking the link')).toHaveCount(0);
  await expect(source(page, 'YouTube')).toHaveAttribute('aria-pressed', 'true');
});

test('a slow picture link does not replace the picture chosen after it', async ({ page }) => {
  const release = await hold(page, 'https://media.test/slow.png', { contentType: 'image/png', body: picture(40, 20) });
  await newQuestion(page);
  const link = page.getByRole('textbox', { name: /Or paste a link/ });
  await link.fill('https://media.test/slow.png');
  await link.press('Enter');
  await page.locator('.image-drop input[type="file"]').setInputFiles(file('chosen.png', 'image/png', picture(60, 30)));
  await expect(preview(page)).toHaveJSProperty('naturalWidth', 60);
  release();
  await expect(page.getByText('Checking the link')).toHaveCount(0);
  await expect(preview(page)).toHaveJSProperty('naturalWidth', 60);
});

test('a crop cancelled while it is being made changes nothing', async ({ page }) => {
  await newQuestion(page);
  await page.locator('.image-drop input[type="file"]').setInputFiles(file('wide.png', 'image/png', picture(80, 40)));
  await page.getByRole('button', { name: 'Crop & resize' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '1:1' }).click();
  // Pictures decode late from here on, like a large photo on a slow phone.
  await page.evaluate(() => {
    const Real = window.Image;
    window.Image = class extends Real {
      set onload(handler: ((event: Event) => void) | null) {
        super.onload = handler && ((event: Event) => { window.setTimeout(() => { handler.call(this, event); (window as { cropDone?: boolean }).cropDone = true; }, 500); });
      }
    } as typeof Image;
  });
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForFunction(() => (window as { cropDone?: boolean }).cropDone);
  await expect(preview(page)).toHaveJSProperty('naturalWidth', 80);
});

test('leaving with an assistant reply that was pasted and not used asks first', async ({ page }) => {
  await page.getByRole('button', { name: 'More ways to add a quiz' }).click();
  await page.getByRole('menuitem', { name: 'Paste from AI' }).click();
  const reply = page.getByRole('textbox', { name: 'Paste the assistant’s reply' });
  await reply.fill('{ "title": "Half an answer"');
  await page.goBack();
  await expect(reply).toHaveCount(0);
  await page.goBack();
  await expect(discard(page)).toBeVisible();
});

test('leaving before the editor has loaded keeps the draft it never offered', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Not saved yet');
  await expect(page.locator('.schema-status')).toContainText(/draft|problem|fix/i);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_editor_draft')).length)).toBe(1);
  const release = await hold(page, '**/assets/EditorScreen-*.js');
  await page.reload();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.getByRole('button', { name: /Create quiz/ })).toBeHidden();
  await page.goBack();
  await expect(page.getByRole('button', { name: /Create quiz/ })).toBeVisible();
  release();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: 'Restore draft' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Not saved yet');
});

test('the language chosen last stays when the other table arrives later', async ({ page }) => {
  const release = await hold(page, '**/assets/dictionaries.pl-*.js');
  const language = (name: string) => page.locator('.language-option', { hasText: name });
  await language('PL').click();
  await language('EN').click();
  const arrived = page.waitForResponse(/dictionaries\.pl-/);
  release();
  await arrived;
  // Time for the late table to be applied, if it were.
  await page.waitForTimeout(300);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('a card picked while a file is being imported stays picked', async ({ page }) => {
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise((resolve) => { (window as { finish?: () => void }).finish = () => void read.call(this).then(resolve); });
    };
  });
  const json = { title: 'Slow import', questions: [{ id: 'a', text: 'Two plus two?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 20 }] };
  await page.locator('.library-actions input[type="file"]').setInputFiles(file('slow.json', 'application/json', Buffer.from(JSON.stringify(json))));
  const card = page.locator('.quiz-card').nth(1).locator('.quiz-select');
  await card.click();
  await page.evaluate(() => (window as { finish?: () => void }).finish!());
  await expect(page.locator('.quiz-card').filter({ hasText: 'Slow import' })).toBeVisible();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
});

test('a reload in the middle of a Practice run is asked about', async ({ page }) => {
  await cardAction(page.locator('.quiz-card').first(), /Duplicate/);
  await page.locator('.quiz-card').first().getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.practice-quit')).toBeVisible();
  const asked = page.waitForEvent('dialog');
  const reload = page.reload();
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.accept();
  await reload;
});
