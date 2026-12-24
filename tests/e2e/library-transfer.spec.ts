import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { cardAction, GREEN_PICTURE, openMedia, silentMp3, storedLibrary } from './fixtures';

const card = (page: Page, title: string) => page.locator('.quiz-card').filter({ hasText: title });
const fileInput = (page: Page) => page.locator('input[type="file"][accept*=".zip"]');

async function remove(page: Page, title: string) {
  await cardAction(card(page, title), 'Delete');
  await page.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(card(page, title)).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
});

async function createQuizWithClipAndPicture(page: Page, title: string) {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('What do you hear?');
  await page.getByPlaceholder('Answer A').fill('This');
  await page.getByPlaceholder('Answer B').fill('That');
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').first().setInputFiles({ name: 'green.png', mimeType: 'image/png', buffer: GREEN_PICTURE });
  await expect(page.getByRole('img', { name: 'Question image preview' })).toBeVisible();
  await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.locator('.media-upload input[type="file"]').setInputFiles({ name: 'song.mp3', mimeType: 'audio/mpeg', buffer: silentMp3(1) });
  await expect(page.getByText('Saved: song.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(card(page, title)).toBeVisible();
}

async function exportAs(page: Page, title: string, item: RegExp) {
  const download = page.waitForEvent('download');
  await cardAction(card(page, title), item);
  return readFile((await (await download).path())!);
}

async function openInEditor(page: Page, title: string) {
  await card(page, title).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(page.getByRole('img', { name: 'Question image preview' })).toHaveAttribute('src', /^data:image\//);
}

test('a ZIP carries the uploaded clip and picture to a library that never had them', async ({ page }) => {
  await createQuizWithClipAndPicture(page, 'Travelling quiz');
  const zip = await exportAs(page, 'Travelling quiz', /^Export ZIP/);
  await remove(page, 'Travelling quiz');
  // Another browser: nothing of the clip is left here.
  await page.evaluate(() => new Promise((resolve) => { const request = indexedDB.deleteDatabase('tapquiz_media_db_v1'); request.onsuccess = request.onerror = request.onblocked = () => resolve(null); }));
  await page.reload();

  await fileInput(page).setInputFiles({ name: 'travel.zip', mimeType: 'application/zip', buffer: zip });
  await expect(card(page, 'Travelling quiz')).toBeVisible();
  await openInEditor(page, 'Travelling quiz');
  await expect(page.getByText('Saved: song.mp3')).toBeVisible();
  await expect(page.locator('.clip-trimmer audio, .clip-trimmer video')).toHaveCount(1);
});

test('a JSON export says the clip stays behind, and importing it asks for the file', async ({ page }) => {
  await createQuizWithClipAndPicture(page, 'Light quiz');
  const json = await exportAs(page, 'Light quiz', /^Export (?!ZIP)/);
  await expect(page.getByText('JSON does not include uploaded audio or video files.')).toBeVisible();
  expect(json.toString()).not.toContain('uploadedMediaId');

  await fileInput(page).setInputFiles({ name: 'light.json', mimeType: 'application/json', buffer: json });
  await expect(page.getByText(/song\.mp3/).first()).toBeVisible();
});

test('what one tab imports or deletes shows up in the other, and saving there keeps it', async ({ page, context }) => {
  const other = await context.newPage();
  await useEnglish(other);
  await other.goto('/');
  await other.getByRole('button', { name: 'Create quiz' }).click();
  await other.getByLabel('Quiz title').fill('Written in the second tab');
  await other.getByLabel('Your question').fill('Second tab question');
  await other.getByPlaceholder('Answer A').fill('1');
  await other.getByPlaceholder('Answer B').fill('2');

  const quiz = { title: 'Imported in the first tab', description: '', questions: [{ id: 'a', text: 'Pick', options: ['A', 'B'], correctOptionIndex: 0, timeLimit: 20 }] };
  await fileInput(page).setInputFiles({ name: 'first.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(card(page, 'Imported in the first tab')).toBeVisible();

  await other.getByRole('button', { name: 'Save quiz' }).click();
  await expect(card(other, 'Imported in the first tab')).toBeVisible();
  await expect(card(page, 'Written in the second tab')).toBeVisible();
  await expect.poll(async () => (await storedLibrary(page, 2)).length).toBe(2);

  await remove(page, 'Imported in the first tab');
  await expect(card(other, 'Imported in the first tab')).toHaveCount(0);
});

test('a picture pasted into the media box becomes the question picture', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await openMedia(page);
  await page.locator('.image-drop').evaluate((box, data) => {
    const clipboard = new DataTransfer();
    clipboard.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'pasted.png', { type: 'image/png' }));
    box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, GREEN_PICTURE.toString('base64'));
  await expect(page.getByRole('img', { name: 'Question image preview' })).toHaveAttribute('src', /^data:image\//);
});

test('a ZIP of a quiz that still waits for its clip says the clip is not in it', async ({ page }) => {
  const question = { text: 'What do you hear?', options: ['This', 'That'], correctOptionIndex: 0, audioSourceType: 'upload', uploadedMediaName: 'song.mp3' };
  await fileInput(page).setInputFiles({ name: 'waiting.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ title: 'Waiting quiz', questions: [question] })) });
  await exportAs(page, 'Waiting quiz', /^Export ZIP/);
  await expect(page.getByText('not included (missing: 1)')).toBeVisible();
});

test('a file that is still being read does not change the quiz a room is being set up for', async ({ page }) => {
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      return new Promise<void>((resolve) => Object.assign(window, { finishReading: resolve })).then(() => read.call(this));
    };
  });
  const title = await page.locator('.quiz-card.selected strong').innerText();
  const quiz = { title: 'Late arrival', questions: [{ id: 'q1', text: 'Early?', options: ['Yes', 'No'], correctOptionIndex: 0, timeLimit: 20 }] };
  await fileInput(page).setInputFiles({ name: 'late.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await page.getByRole('button', { name: 'Set up a Room' }).click();
  await expect(page.locator('.setup-quiz-card strong')).toHaveText(title);
  await page.evaluate(() => (window as unknown as { finishReading: () => void }).finishReading());
  await expect(page.locator('.toast-item').filter({ hasText: /import/i })).toBeVisible();
  await expect(page.locator('.setup-quiz-card strong')).toHaveText(title);
});
