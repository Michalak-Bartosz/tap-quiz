import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { cardAction, openMedia, silentMp3 } from './fixtures';

// The library and its clips are shared by every tab of the browser: what one tab deletes, another may still be editing.

const title = 'Two tabs quiz';

const card = (page: Page) => page.locator('.quiz-card').filter({ hasText: title });

/** How many uploaded files the browser keeps. */
const storedClips = (page: Page) => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open('tapquiz_media_db_v1');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const count = open.result.transaction('media').objectStore('media').count();
    count.onsuccess = () => { open.result.close(); resolve(count.result); };
    count.onerror = () => reject(count.error);
  };
}));

/** Saves a quiz with a clip in one tab, opens it in that tab's editor and deletes it in a second tab. */
async function deleteWhileEdited(editing: Page): Promise<Page> {
  await editing.goto('/');
  await editing.getByRole('button', { name: 'Create quiz' }).click();
  await editing.getByLabel('Quiz title').fill(title);
  await editing.getByLabel('Your question').fill('Which sound is attached?');
  await editing.getByPlaceholder('Answer A').fill('A bell');
  await editing.getByPlaceholder('Answer B').fill('A drum');
  await openMedia(editing);
  await editing.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File' }).click();
  await editing.locator('input[type="file"][accept*=".mp3"]').setInputFiles({ name: 'clip.mp3', mimeType: 'audio/mpeg', buffer: silentMp3(0) });
  await expect(editing.getByText('Saved: clip.mp3')).toBeVisible();
  await editing.getByRole('button', { name: 'Save quiz' }).click();
  await card(editing).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(editing.getByText('Saved: clip.mp3')).toBeVisible();

  const other = await editing.context().newPage();
  await other.goto('/');
  await cardAction(card(other), 'Delete');
  await other.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(card(other)).toHaveCount(0);
  await expect(other.locator('.toast-item').filter({ hasText: 'Quiz deleted' })).toBeVisible();
  return other;
}

test.beforeEach(async ({ context }) => { await useEnglish(context); });

test('keeps the clip of a quiz deleted in another tab while this one still edits it', async ({ page }) => {
  const other = await deleteWhileEdited(page);
  await page.getByLabel('Quiz title').fill(`${title} again`);
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(card(page)).toBeVisible();
  await expect(card(other)).toBeVisible();

  await other.reload();
  await card(other).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(other.getByText('Saved: clip.mp3')).toBeVisible();
  expect(await storedClips(other)).toBe(1);
});

test('deletes the clip once the tab that was editing the deleted quiz leaves the editor', async ({ page }) => {
  const other = await deleteWhileEdited(page);
  expect(await storedClips(other)).toBe(1);
  await page.getByRole('button', { name: 'Back to library' }).click();
  await expect(page.getByRole('button', { name: 'Create quiz' })).toBeVisible();
  await expect.poll(() => storedClips(other)).toBe(0);
});
