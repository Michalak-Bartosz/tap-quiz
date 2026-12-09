import { expect, test } from '@playwright/test';
import { cardAction } from './fixtures';

const PORTRAIT_PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAABQCAIAAADk7aCWAAAAQklEQVR4nO3NQQEAQAQAsHNRlNRJSjF4bAUW2fU2/JVVLBaLxWKxWCwWi8VisVgsFovFYrFYLBaLxWKxWCwWi8/GA6zaAeN48AQAAAAAAElFTkSuQmCC';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

test('duplicating a quiz keeps its language and translations', async ({ page }) => {
  await cardAction(page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }), 'Duplicate');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tapquiz_custom_quizzes_v1')!)[0].quiz);
  expect(stored.language).toBe('en');
  const ids = stored.questions.map((question: { id: string }) => question.id);
  expect(Object.keys(stored.translations.pl.questions).sort()).toEqual([...ids].sort());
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
  const box = await page.locator('.crop-viewport').boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs(box!.width - box!.height)).toBeLessThan(2);
});

test.describe('system theme', () => {
  test.use({ colorScheme: 'dark' });
  test('follows the system dark mode until the user chooses a theme', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('tapquiz_settings_v1'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#121413');
  });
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
  await expect(page.locator('.translation-form input[value="Pędami bambusa"]')).toHaveCount(0);
  await expect(page.locator('.translation-form input[value="Korą drzew"]')).toHaveCount(1);
  await expect(page.locator('.language-status')).toContainText('Complete');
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
  await expect(page.locator('.quiz-card')).toHaveCount(3);
  await triggers.last().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await page.getByRole('alertdialog').getByRole('button').last().click();
  await expect(page.locator('.quiz-card')).toHaveCount(2);
  await expect(page.locator('.quiz-select').last()).toBeFocused();
});
