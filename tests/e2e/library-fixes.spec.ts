import { expect, test } from '@playwright/test';
import { DEMO_QUIZZES } from '../../src/domain';
import { cardAction, storedLibrary } from './fixtures';

const PORTRAIT_PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAABQCAIAAADk7aCWAAAAQklEQVR4nO3NQQEAQAQAsHNRlNRJSjF4bAUW2fU2/JVVLBaLxWKxWCwWi8VisVgsFovFYrFYLBaLxWKxWCwWi8/GA6zaAeN48AQAAAAAAElFTkSuQmCC';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

test('duplicating a quiz keeps its language and translations', async ({ page }) => {
  await cardAction(page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }), 'Duplicate');
  const stored = (await storedLibrary(page))[0].quiz;
  expect(stored.language).toBe('en');
  const ids = stored.questions.map((question: { id: string }) => question.id);
  expect(Object.keys(stored.translations!.pl!.questions).sort()).toEqual([...ids].sort());
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz (copy)' }).getByRole('button', { name: 'Edit quiz' }).click();
  await page.locator('.language-tabs').getByRole('button', { name: /^PL/ }).click();
  await expect(page.locator('.language-status')).toContainText('Complete');
});

test('duplicating a question copies its translation', async ({ page }) => {
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: 'Duplicate question 1' }).click();
  await page.locator('.language-tabs').getByRole('button', { name: /^PL/ }).click();
  await expect(page.locator('.language-status')).toContainText('Complete');
});

test('the crop window keeps the chosen aspect ratio for tall pictures', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('button', { name: 'Add media' }).click();
  await page.locator('.image-drop input[type=file]').setInputFiles({ name: 'tall.png', mimeType: 'image/png', buffer: Buffer.from(PORTRAIT_PNG, 'base64') });
  await page.getByRole('button', { name: /Crop/ }).click();
  await page.getByRole('button', { name: '1:1', exact: true }).click();
  // Polled: the window takes the new shape a render or two after the click.
  await expect.poll(async () => {
    const box = await page.locator('.crop-viewport').boundingBox();
    return box ? Math.abs(box.width - box.height) : Infinity;
  }).toBeLessThan(2);
});

test('follows the system colour scheme until the user chooses a theme', async ({ browser, baseURL }) => {
  // A context of its own: the one above starts every visit with a saved theme.
  const context = await browser.newContext({ baseURL, colorScheme: 'dark', serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#121413');
  // A visit saves nothing about the theme, so the next one still follows the system.
  await page.reload();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('.theme-toggle:not(.haptics-toggle)').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await context.close();
});

test('offers to restore the draft of a new quiz that was never saved', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('Draft survivor');
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('tapquiz_editor_draft_v1:')))).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('button', { name: 'Restore draft' }).click();
  await expect(page.getByLabel('Quiz title')).toHaveValue('Draft survivor');
});

test('removing a base answer removes the matching translated answer', async ({ page }) => {
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: 'Remove answer 2' }).click();
  await page.locator('.language-tabs').getByRole('button', { name: /^PL/ }).click();
  await expect(page.locator('.translation-form input[value="Na Madagaskarze"]')).toHaveCount(0);
  await expect(page.locator('.translation-form input[value="W Papui-Nowej Gwinei"]')).toHaveCount(1);
  await expect(page.locator('.language-status')).toContainText('Complete');
});

test.describe('crop dialog', () => {
  async function openCrop(page: import('@playwright/test').Page, width: number, height: number) {
    await page.getByRole('button', { name: 'Create quiz' }).click();
    await page.getByRole('button', { name: 'Add media' }).click();
    const buffer = Buffer.from(await page.evaluate(async ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const context = canvas.getContext('2d')!;
      context.fillStyle = 'teal'; context.fillRect(0, 0, w, h);
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, [width, height]));
    await page.locator('.image-drop input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer });
    await page.getByRole('button', { name: /Crop/ }).click();
  }

  test('an extremely thin picture still gets a crop window that can be grabbed', async ({ page }) => {
    await openCrop(page, 1, 400);
    const box = await page.locator('.crop-viewport').boundingBox();
    expect(box!.width).toBeGreaterThan(40);
    expect(box!.height / box!.width).toBeLessThan(4.2);
  });

  test('returns focus to the Crop button and traps Tab inside the dialog', async ({ page }) => {
    await openCrop(page, 80, 40);
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.crop-dialog')))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.crop-dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Crop/ })).toBeFocused();
  });

  test('arrow keys pan the picture inside the crop window', async ({ page }) => {
    await openCrop(page, 400, 200);
    await page.getByRole('button', { name: '1:1', exact: true }).click();
    const image = page.locator('.crop-viewport img');
    const before = await image.evaluate((el) => (el as HTMLElement).style.left);
    await page.locator('.crop-viewport').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await image.evaluate((el) => (el as HTMLElement).style.left)).not.toBe(before);
  });
});

test('library menus: Tab leaves the menu to the next control, delete keeps keyboard focus in the list', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  const triggers = page.getByRole('button', { name: /^More actions for/ });
  await triggers.first().focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.locator('.quiz-select').nth(1)).toBeFocused();
  await triggers.first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: /^Duplicate/ }).click();
  await expect(page.locator('.quiz-card')).toHaveCount(DEMO_QUIZZES.length + 1);
  await triggers.last().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await page.getByRole('alertdialog').getByRole('button').last().click();
  await expect(page.locator('.quiz-card')).toHaveCount(DEMO_QUIZZES.length);
  await expect(page.locator('.quiz-select').last()).toBeFocused();
});

test('imports a Finder-style package and cuts over-long titles to the editor limit', async ({ page }) => {
  const { zipSync, strToU8 } = await import('fflate');
  const quiz = { title: 'T'.repeat(90), language: 'en', questions: [{ id: 'f1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  const packed = Buffer.from(zipSync({
    '__MACOSX/pack/._quiz.json': strToU8('not json'),
    'pack/manifest.json': strToU8('{"version":1,"media":[]}'),
    'pack/quiz.json': strToU8(JSON.stringify(quiz)),
  }));
  await page.locator('input[type=file]').first().setInputFiles({ name: 'pack.zip', mimeType: 'application/zip', buffer: packed });
  await expect(page.locator('.toast-item')).toContainText('1 quiz imported.');
  await expect(page.locator('.quiz-card', { hasText: 'T'.repeat(70) })).toHaveCount(1);
  await expect(page.locator('.quiz-card', { hasText: 'T'.repeat(71) })).toHaveCount(0);
});

test('an import the search would hide ends the search and shows the new quiz', async ({ page }) => {
  // The search box appears with a longer library only.
  for (let copy = 0; copy < 3; copy += 1) await cardAction(page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).first(), 'Duplicate');
  const search = page.getByRole('searchbox', { name: 'Search quizzes' });
  await search.fill('koala');
  const quiz = { title: 'Zebra crossing', description: '', questions: [{ id: 'z', text: 'Stripes?', options: ['Yes', 'No'], correctOptionIndex: 0, timeLimit: 20 }] };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'zebra.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(page.locator('.quiz-card.selected')).toContainText('Zebra crossing');
  await expect(search).toHaveValue('');
});
