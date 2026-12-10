import { expect, test, type Page } from '@playwright/test';
import { openMedia, storedLibrary } from './fixtures';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');
const KEY = 'tapquiz_custom_quizzes_v1';
const dataUrl = `data:image/png;base64,${PNG.toString('base64')}`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
});

const savedLibrary = async (page: Page) => JSON.stringify(await storedLibrary(page));
const legacyKey = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

async function createQuizWithPicture(page: Page, title: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which picture?');
  await page.getByPlaceholder('Answer A').fill('This one');
  await page.getByPlaceholder('Answer B').fill('That one');
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').first().setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.editor-image-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toBeVisible();
}

async function pictureInEditorAfterReload(page: Page, title: string) {
  await page.reload();
  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Edit quiz' }).click();
  return page.locator('.editor-image-preview');
}

test('keeps the library with its pictures in IndexedDB, nothing in localStorage, and restores them after reload', async ({ page }) => {
  await createQuizWithPicture(page, 'Picture quiz');
  await expect.poll(() => savedLibrary(page)).toContain('data:image/png');
  expect(await legacyKey(page)).toBeNull();
  const preview = await pictureInEditorAfterReload(page, 'Picture quiz');
  await expect(preview).toHaveAttribute('src', /^data:image\/png/);
});

test('migrates a library saved by an older version into IndexedDB without losing pictures', async ({ page }) => {
  await page.addInitScript(([key, url]) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify([{
      storageId: 'legacy', createdAt: 1, updatedAt: 1,
      quiz: { title: 'Legacy picture quiz', description: '', language: 'en', questions: [{ id: 'l1', text: 'Which picture?', options: ['a', 'b'], correctOptionIndex: 0, imageUrl: url }] },
    }]));
  }, [KEY, dataUrl]);
  await page.goto('/');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Legacy picture quiz' })).toBeVisible();
  await expect.poll(() => savedLibrary(page)).toContain('data:image/png');
  await expect.poll(() => legacyKey(page)).toBeNull(); // the old copy is dropped once the new one is verified
  const preview = await pictureInEditorAfterReload(page, 'Legacy picture quiz');
  await expect(preview).toHaveAttribute('src', dataUrl);
});

test('practice shows a stored picture after reload', async ({ page }) => {
  await createQuizWithPicture(page, 'Practice picture');
  await page.reload();
  await page.locator('.quiz-card').filter({ hasText: 'Practice picture' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.practice-media .host-question-image')).toHaveAttribute('src', /^data:image\/png/);
});

test('keeps working when IndexedDB refuses the image store', async ({ page }) => {
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = ((name: string, version?: number) => {
      if (name === 'tapquiz_images_v1') throw new Error('IndexedDB denied');
      return open(name, version);
    }) as typeof indexedDB.open;
  });
  await createQuizWithPicture(page, 'Inline picture');
  await expect.poll(() => savedLibrary(page)).toContain('data:image/png');
  const preview = await pictureInEditorAfterReload(page, 'Inline picture');
  await expect(preview).toHaveAttribute('src', /^data:image\/png/);
});

test('removes a picture that disappeared from IndexedDB and says so', async ({ page }) => {
  await page.addInitScript((key) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify([{
      storageId: 'gone', createdAt: 1, updatedAt: 1,
      quiz: { title: 'Lost picture quiz', description: '', language: 'en', questions: [{ id: 'g1', text: 'Which picture?', options: ['a', 'b'], correctOptionIndex: 0, imageUrl: 'tqimg:deadbeef-10' }] },
    }]));
  }, KEY);
  await page.goto('/');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Lost picture quiz' })).toBeVisible();
  await expect(page.locator('.toast-item').filter({ hasText: 'could not be found' })).toBeVisible({ timeout: 10_000 });
});

test('exports a stored picture inside the JSON file after a reload', async ({ page }, testInfo) => {
  await createQuizWithPicture(page, 'Export picture');
  await page.reload();
  const card = page.locator('.quiz-card').filter({ hasText: 'Export picture' });
  const download = page.waitForEvent('download');
  await card.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: /Export file \(JSON\)/ }).click();
  const file = testInfo.outputPath('export.json');
  await (await download).saveAs(file);
  const { readFile } = await import('node:fs/promises');
  expect(JSON.parse(await readFile(file, 'utf8')).questions[0].imageUrl).toMatch(/^data:image\/png;base64,/);
});

test('an autosaved draft keeps its picture in IndexedDB and restores it after a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('Draft with picture');
  await page.getByLabel('Your question').fill('Which picture?');
  await page.getByPlaceholder('Answer A').fill('This one');
  await page.getByPlaceholder('Answer B').fill('That one');
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').first().setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.schema-status')).toContainText('Draft saved');
  // The picture moves to IndexedDB a moment after the draft is saved; the draft then keeps only its reference.
  const readDraft = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tapquiz_editor_draft_v1:')).map(([, value]) => value).join(''));
  await expect.poll(readDraft).toContain('tqimg:');
  expect(await readDraft()).not.toContain('data:image');
  await page.reload();
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('button', { name: 'Restore draft' }).click();
  await expect(page.locator('.editor-image-preview')).toHaveAttribute('src', /^data:image\/png/);
});
