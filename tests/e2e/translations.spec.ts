import { expect, test } from '@playwright/test';
import { storedLibrary } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });
  await page.goto('/');
});

test('adds a Polish translation to a quiz and keeps it after saving', async ({ page }) => {
  const title = `Translated ${Date.now()}`;
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which answer is correct?');
  await page.getByPlaceholder('Answer A').fill('First');
  await page.getByPlaceholder('Answer B').fill('Second');

  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  const tab = page.locator('.language-tabs').getByRole('button', { name: /^PL/ });
  await expect(tab).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.language-status')).toContainText('0 / 4 translated');

  await page.locator('.sidebar-select').first().click();
  await page.locator('.translation-form textarea').first().fill('Która odpowiedź jest poprawna?');
  await page.locator('.translation-form input').nth(0).fill('Pierwsza');
  await page.locator('.translation-form input').nth(1).fill('Druga');
  await expect(page.locator('.language-status')).toContainText('3 / 4 translated');

  await page.locator('.sidebar-details').click();
  await page.locator('.translation-form input').first().fill(`Przetłumaczony ${title}`);
  await expect(page.locator('.language-status')).toContainText('Complete');

  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const quiz = (await storedLibrary(page))[0].quiz;
  expect(quiz.language).toBe('en');
  expect(quiz.translations.pl.questions[quiz.questions[0].id].options).toEqual(['Pierwsza', 'Druga']);
});

test('translated answers come back with their answers after a look at another question type', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('Types and languages');
  await page.getByLabel('Your question').fill('Which one?');
  await page.getByPlaceholder('Answer A').fill('Dog');
  await page.getByPlaceholder('Answer B').fill('Cat');
  const languages = page.locator('.language-tabs');
  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  await page.locator('.sidebar-select').first().click();
  await page.locator('.translation-form input').nth(0).fill('Pies');
  await page.locator('.translation-form input').nth(1).fill('Kot');

  const kinds = page.getByRole('group', { name: 'Question type' });
  await languages.getByRole('button', { name: /^EN/ }).click();
  await kinds.getByRole('button', { name: 'Number slider' }).click();
  await kinds.getByRole('button', { name: 'True / False' }).click();
  await kinds.getByRole('button', { name: 'Multiple choice' }).click();
  await expect(page.getByRole('textbox', { name: 'Answer A' })).toHaveValue('Dog');

  await languages.getByRole('button', { name: /^PL/ }).click();
  await expect(page.locator('.translation-form input').nth(0)).toHaveValue('Pies');
  await expect(page.locator('.translation-form input').nth(1)).toHaveValue('Kot');
});

test('the built-in demo quizzes are fully translated', async ({ page }) => {
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  const pl = page.locator('.language-tabs').getByRole('button', { name: /^PL/ });
  await pl.click();
  await expect(page.locator('.language-status')).toContainText('Complete');
});

test('a long unbroken title in translation mode does not widen the page on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('x'.repeat(70));
  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  await expect(page.locator('.studio-title-readonly')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
