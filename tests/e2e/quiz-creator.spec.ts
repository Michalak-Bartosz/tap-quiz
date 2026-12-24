import { expect, test, type Page } from '@playwright/test';
import { cardAction, mockDemoMedia, openMedia, silentMp3, storedLibrary } from './fixtures';
import { useEnglish } from './helpers/app';

// 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
});

async function createQuiz(page: Page, title: string) {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which answer is correct?');
  await page.getByPlaceholder('Answer A').fill('First');
  await page.getByPlaceholder('Answer B').fill('Second');
}

test('duplicates a quiz into an independent copy that survives a reload', async ({ page }) => {
  const title = `Original ${Date.now()}`;
  await createQuiz(page, title);
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const card = page.locator('.quiz-card').filter({ hasText: title }).first();
  await cardAction(card, 'Duplicate');
  await expect(page.locator('.quiz-card').filter({ hasText: `${title} (copy)` })).toHaveCount(1);
  await page.reload();
  const copy = page.locator('.quiz-card').filter({ hasText: `${title} (copy)` });
  await expect(copy).toHaveCount(1);
  await cardAction(copy, 'Delete');
  await page.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: `${title} (copy)` })).toHaveCount(0);
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(1);
});

test('duplicates a built-in demo quiz as an editable user quiz', async ({ page }) => {
  await cardAction(page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }), 'Duplicate');
  const copy = page.locator('.quiz-card').filter({ hasText: 'Koala quiz (copy)' });
  await expect(copy).toContainText('Your quiz');
  await copy.getByRole('button', { name: /More actions/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('built-in demo quizzes open in the editor with their kinds and linked media', async ({ page }) => {
  await mockDemoMedia(page);
  const stored = await page.evaluate(() => localStorage.getItem('tapquiz_custom_quizzes_v1'));
  expect(stored).toBeNull();
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  const kind = (name: string) => page.locator('.kind-segmented').getByRole('button', { name });
  await page.locator('.sidebar-select').nth(1).click();
  await expect(kind('True / False')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.sidebar-select').nth(2).click();
  await expect(page.locator('.editor-image-preview')).toHaveCount(1);
  await page.locator('.sidebar-select').nth(4).click();
  await expect(kind('Put in order')).toHaveAttribute('aria-pressed', 'true');
  const source = (name: string) => page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name });
  await page.locator('.sidebar-select').nth(7).click();
  await expect(source('Link')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.sidebar-select').nth(8).click();
  await expect(source('YouTube')).toHaveAttribute('aria-pressed', 'true');
});

test('keeps the editor open and explains it when browser storage is full', async ({ page }) => {
  await createQuiz(page, `Quota ${Date.now()}`);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (this.name === 'quizzes') throw new DOMException('full', 'QuotaExceededError');
      return original.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'storage is full' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toBeVisible();
});

test('embeds a picked image, previews it and can remove it again', async ({ page }) => {
  const title = `Image quiz ${Date.now()}`;
  await createQuiz(page, title);
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.editor-image-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  expect(JSON.stringify(await storedLibrary(page))).toContain('data:image/png'); // the picture is saved with the quiz in IndexedDB
  await page.locator('.quiz-card').filter({ hasText: title }).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(page.locator('.editor-image-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Remove image' }).click();
  await expect(page.locator('.editor-image-preview')).toHaveCount(0);
});

test('rejects a non-image file picked as the question image', async ({ page }) => {
  await createQuiz(page, `Bad image ${Date.now()}`);
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert').filter({ hasText: 'PNG, JPEG, WebP or GIF' })).toBeVisible();
  await expect(page.locator('.editor-image-preview')).toHaveCount(0);
});

test('missing media follows its question after the quiz is reordered or trimmed', async ({ page }) => {
  const title = `Pending ${Date.now()}`;
  const question = (id: string) => ({
    id,
    text: `Question ${id}`,
    options: ['A', 'B'],
    correctOptionIndex: 0,
    timeLimit: 20,
    pointsWeight: 1,
    audioSourceType: 'upload',
    uploadedMediaName: `${id}.mp3`,
    uploadedMediaMimeType: 'audio/mpeg',
  });
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'two-missing.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ title, description: '', questions: [question('first'), question('second')] })),
  });
  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card.locator('.quiz-badge-warning')).toContainText('Missing files: 2');
  await card.getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: 'Delete question 1' }).click();
  await expect(page.locator('.inline-alert')).toHaveCount(1);
  await expect(page.locator('.inline-alert')).toContainText('second.mp3');
  await page.locator('input[type="file"][multiple]').setInputFiles({
    name: 'q1-clip.mp3',
    mimeType: 'audio/mpeg',
    buffer: silentMp3(2),
  });
  await expect(page.getByText('Saved: q1-clip.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: title }).locator('.quiz-badge-warning')).toHaveCount(0);
});

test('describes an invalid import in the interface language', async ({ page }) => {
  await page.getByRole('button', { name: 'Polski' }).click();
  // The language switch loads the Polish table first: the error is worded in the language at the moment of the import.
  await expect(page.getByRole('button', { name: 'Polski' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      title: 'Zepsuty quiz',
      description: '',
      questions: [{ id: 'q', text: 'Pytanie testowe', options: ['A', 'B'], correctOptionIndex: 5, timeLimit: 20, pointsWeight: 1 }],
    })),
  });
  await expect(page.getByRole('alert')).toContainText('Nie można zaimportować „Zepsuty quiz”: pytanie 1:');
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{ nope'),
  });
  await expect(page.getByRole('alert').filter({ hasText: 'nie jest poprawnym' })).toContainText('nie jest poprawnym plikiem');
});

test('deleting a quiz needs a confirmation that can be dismissed', async ({ page }) => {
  const title = `Keep me ${Date.now()}`;
  await createQuiz(page, title);
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const card = page.locator('.quiz-card').filter({ hasText: title });
  await cardAction(card, 'Delete');
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(card).toHaveCount(1);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('saving a demo that was not changed leaves it the built-in one', async ({ page }) => {
  // The first card is the Koala demo, whatever its title is in the language of the app.
  const koala = page.locator('.quiz-card').first();
  await koala.getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(koala).toContainText('TapQuiz original');
  // Still the built-in one, so it follows the language of the app.
  await page.locator('.language-option').filter({ hasText: 'PL' }).first().click();
  await expect(koala).toContainText('Quiz o koalach');
});

test('restoring a demo quiz asks first and then returns the factory version', async ({ page }) => {
  const koala = () => page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  await koala().getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByLabel('Quiz title').fill('Koala quiz remix');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Koala quiz remix' })).toBeVisible();
  await cardAction(koala(), 'Restore original');
  await expect(page.getByRole('alertdialog')).toContainText('Your edits to this demo quiz will be lost');
  await page.getByRole('button', { name: 'Restore original', exact: true }).last().click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Koala quiz remix' })).toHaveCount(0);
  await expect(koala()).toHaveCount(1);
});

test('only the saved quiz changes its last-modified time', async ({ page }) => {
  const first = `First ${Date.now()}`;
  await createQuiz(page, first);
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const readStamps = async (minimum: number) => (await storedLibrary(page, minimum)).map((entry) => [entry.quiz.title, entry.updatedAt] as const);
  const before = await readStamps(1);
  await page.waitForTimeout(30);
  await createQuiz(page, `Second ${Date.now()}`);
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const after = await readStamps(2);
  expect(before.find(([name]) => name === first)?.[1]).toBeDefined();
  expect(after.find(([name]) => name === first)?.[1]).toBe(before.find(([name]) => name === first)?.[1]);
});

test('time and points fields can be cleared and retyped without a stray leading zero', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  const time = page.locator('input[id^=time-]');
  const points = page.locator('input[id^=points-]');
  await time.fill('');
  await time.pressSequentially('45');
  await expect(time).toHaveValue('45');
  await expect(page.getByRole('button', { name: '45s', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await points.fill('');
  await points.pressSequentially('0.5');
  await expect(points).toHaveValue('0.5');
  await time.fill('');
  await time.blur();
  await expect(time).toHaveValue('45');
});

test('answers survive a detour through the slider or short-answer kind', async ({ page }) => {
  await createQuiz(page, `Detour ${Date.now()}`);
  const kind = (name: string) => page.locator('.kind-segmented').getByRole('button', { name });
  await kind('Number slider').click();
  await kind('Short answer').click();
  await kind('Multiple choice').click();
  await expect(page.getByPlaceholder('Answer A')).toHaveValue('First');
  await expect(page.getByPlaceholder('Answer B')).toHaveValue('Second');
});

test('a new clip answers from its start by default, the switch can be turned off and the choice survives saving', async ({ page }) => {
  const title = `Tune ${Date.now()}`;
  await createQuiz(page, title);
  await page.getByRole('button', { name: 'Add media' }).click();
  await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'Link' }).click();
  const toggle = page.getByRole('checkbox', { name: /Answer from the start of the clip/ });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await toggle.check();
  await page.getByPlaceholder('https://…').fill('https://example.com/song.mp3');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const stored = await page.evaluate(async () => {
    const open = indexedDB.open('tapquiz_library_v1');
    const db: IDBDatabase = await new Promise((resolve, reject) => { open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error); });
    const all: Array<{ quiz?: { questions: Array<{ answerFromClipStart?: boolean }> } }> = await new Promise((resolve, reject) => {
      const request = db.transaction('quizzes').objectStore('quizzes').getAll();
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    return JSON.stringify(all);
  });
  expect(stored).toContain('"answerFromClipStart":true');
});
