import { expect, test, type Page } from '@playwright/test';
import { storedLibrary } from './fixtures';
import { useEnglish } from './helpers/app';

/** The picker is one folded line until it is opened. */
async function pickTemplate(page: Page, id: string): Promise<void> {
  await page.getByRole('heading', { name: 'Start from a template' }).click();
  await page.locator(`[data-template="${id}"]`).click();
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
});

test('a template fills the blank quiz, can be undone, and the picker leaves once there is content', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Start from a template' })).toBeVisible();
  await pickTemplate(page, 'music');
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Music quiz with buzzers');
  await expect(page.locator('.sidebar-item')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Start from a template' })).toHaveCount(0);
  await page.locator('.toast-item').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Start from a template' })).toBeVisible();
});

test('a template can be saved as a quiz of its own, with its suggested rules', async ({ page }) => {
  await pickTemplate(page, 'sprint');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const saved = await storedLibrary(page);
  expect(saved).toHaveLength(1);
  expect(saved[0].quiz).toMatchObject({ title: 'Ten-second sprint', suggestedRules: 'SPRINT' });
});

test('typing a title first hides the picker', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Mine');
  await expect(page.getByRole('heading', { name: 'Start from a template' })).toHaveCount(0);
});

test('the picker stays while an untouched question goes through every type', async ({ page }) => {
  const heading = page.getByRole('heading', { name: 'Start from a template' });
  const types = page.getByRole('group', { name: 'Question type' });
  for (const name of ['True / False', 'Put in order', 'Number slider', 'Short answer', 'Spoken answer', 'True / False', 'Multiple choice']) {
    const type = types.getByRole('button', { name });
    await type.click();
    await expect(type).toHaveAttribute('aria-pressed', 'true');
    await expect(heading).toBeVisible();
  }
});

test('a template put into a saved quiz that was emptied saves over it, with no talk of another tab', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Old quiz');
  await page.getByLabel('Your question').fill('An old question?');
  await page.getByPlaceholder('Answer A').fill('Yes');
  await page.getByPlaceholder('Answer B').fill('No');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await page.getByRole('button', { name: 'Edit quiz: Old quiz' }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('');
  await page.getByLabel('Your question').fill('');
  await page.getByPlaceholder('Answer A').fill('');
  await page.getByPlaceholder('Answer B').fill('');
  await pickTemplate(page, 'sprint');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();

  await expect(page.getByRole('button', { name: /Create quiz/ })).toBeVisible();
  const saved = await storedLibrary(page);
  expect(saved.map((entry) => entry.quiz.title)).toEqual(['Ten-second sprint']);
});
