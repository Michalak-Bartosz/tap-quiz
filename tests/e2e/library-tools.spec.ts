import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { openMedia } from './fixtures';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');

const card = (page: Page, title: string) => page.locator('.quiz-card').filter({ hasText: title });

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
});

test('a quiz is imported from the menu and comes back out as a ZIP that imports again', async ({ page }) => {
  await page.goto('/');
  const quiz = { title: 'Menu quiz', description: '', questions: [{ id: 'a', text: 'Pick one', options: ['A', 'B'], correctOptionIndex: 0, timeLimit: 20 }] };
  await page.getByRole('button', { name: 'More ways to add a quiz' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Import quiz' }).click();
  await (await chooser).setFiles({ name: 'menu.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(card(page, 'Menu quiz')).toBeVisible();

  await page.getByRole('button', { name: 'More actions for Menu quiz' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Export ZIP: Menu quiz' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.zip$/);
  const bytes = await readFile((await file.path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles({ name: 'again.zip', mimeType: 'application/zip', buffer: bytes });
  await expect(card(page, 'Menu quiz')).toHaveCount(2);
});

test('Practice can be played in the other language of a quiz', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'two', quiz: {
      title: 'Two languages', description: '', language: 'en',
      questions: [{ id: 'a', text: 'Which animal barks?', options: ['Dog', 'Cat'], correctOptionIndex: 0, timeLimit: 30 }],
      translations: { pl: { title: 'Dwa języki', description: '', questions: { a: { text: 'Które zwierzę szczeka?', options: ['Pies', 'Kot'] } } } },
    } }]));
  });
  await page.goto('/');
  await card(page, 'Two languages').getByRole('button', { name: 'Practice solo: Two languages' }).click();
  await page.getByRole('button', { name: /^Quiz language/ }).click();
  await page.getByRole('option', { name: 'Polish' }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText('Które zwierzę szczeka?')).toBeVisible();
  await expect(page.getByRole('button', { name: /Pies/ })).toBeVisible();
});

test('the install button appears when the browser offers it and goes away once used', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Install app' });
  // The app listens for the offer once it is on screen: an event sent to the still empty page is lost.
  await expect(page.locator('.quiz-card').first()).toBeVisible();
  await expect(button).toHaveCount(0);
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { (window as unknown as { prompted: boolean }).prompted = true; },
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(event);
  });
  await button.click();
  await expect(button).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
});

test('says once that a browser which keeps no data will lose the quiz', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new DOMException('blocked', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Short-lived');
  await page.getByRole('textbox', { name: 'Your question' }).fill('Still here?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('No');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(card(page, 'Short-lived')).toBeVisible();
  await expect(page.locator('.toast-item').filter({ hasText: 'is not keeping data' })).toBeVisible();
});

for (const [name, full, message] of [
  ['pictures stay inside the quiz when the picture store is not there', false, 'pictures are saved inside the quiz'],
  ['says when a picture could not be saved at all', true, 'Pictures could not be saved'],
] as const) {
  test(name, async ({ page }) => {
    await page.addInitScript((full) => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (this: IDBFactory, database: string, version?: number) {
        if (database === 'tapquiz_images_v1') throw new DOMException('blocked', 'SecurityError');
        return open.call(this, database, version);
      };
      if (!full) return;
      // Room for everything but the picture itself.
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (value.includes('data:image/')) throw new DOMException('full', 'QuotaExceededError');
        set.call(this, key, value);
      };
    }, full);
    await page.goto('/');
    await page.getByRole('button', { name: /Create quiz/ }).click();
    await openMedia(page);
    await page.locator('.image-drop input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.locator('.toast-item').filter({ hasText: message })).toBeVisible();
  });
}
