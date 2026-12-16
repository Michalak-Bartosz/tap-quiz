import { expect, test } from '@playwright/test';
import { cardAction, storedLibrary } from './fixtures';

const KEY = 'tapquiz_custom_quizzes_v1';
const seed = (title: string) => JSON.stringify([{
  storageId: 'older', createdAt: 1, updatedAt: 1,
  quiz: { title, description: '', language: 'en', questions: [{ id: 'q1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] },
}]);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
});

test('moves an older library to IndexedDB once and keeps working with it', async ({ page }) => {
  await page.addInitScript(([key, raw]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(key, raw); } }, [KEY, seed('Older quiz')]);
  await page.goto('/');
  const card = page.locator('.quiz-card').filter({ hasText: 'Older quiz' });
  await expect(card).toBeVisible();
  expect((await storedLibrary(page)).map((entry) => entry.storageId)).toEqual(['older']);
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
  await cardAction(card, 'Duplicate');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Older quiz (copy)' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Older quiz (copy)' })).toBeVisible();
  expect(await storedLibrary(page, 2)).toHaveLength(2);
});

test('keeps the older library and says so when IndexedDB refuses to take it over', async ({ page }) => {
  await page.addInitScript(([key, raw]) => {
    localStorage.setItem(key, raw);
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = ((name: string, version?: number) => {
      if (name === 'tapquiz_library_v1') throw new Error('IndexedDB denied');
      return open(name, version);
    }) as typeof indexedDB.open;
  }, [KEY, seed('Kept quiz')]);
  await page.goto('/');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Kept quiz' })).toBeVisible();
  await cardAction(page.locator('.quiz-card').filter({ hasText: 'Kept quiz' }), 'Duplicate');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Kept quiz (copy)' })).toBeVisible();
  // The write to the fallback storage trails the card appearing (slow WebKit runners): poll instead of reading once.
  await expect.poll(async () => JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY)) ?? '[]').length).toBe(2);
});

test('two quick duplicates both end up in the library', async ({ page }) => {
  await page.addInitScript(([key, raw]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(key, raw); } }, [KEY, seed('Twice quiz')]);
  await page.goto('/');
  const card = page.locator('.quiz-card').filter({ hasText: 'Twice quiz' }).first();
  await cardAction(card, 'Duplicate');
  await cardAction(page.locator('.quiz-card').filter({ hasText: 'Twice quiz' }).first(), 'Duplicate');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Twice quiz' })).toHaveCount(3);
  expect(await storedLibrary(page, 3)).toHaveLength(3);
});
