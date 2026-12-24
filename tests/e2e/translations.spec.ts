import { expect, test } from '@playwright/test';
import { storedLibrary } from './fixtures';
import { useEnglish } from './helpers/app';

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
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
  expect(quiz.translations!.pl!.questions[quiz.questions[0].id].options).toEqual(['Pierwsza', 'Druga']);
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

test('a judged part has a translation of its own, also after others were removed', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('Parts and languages');
  await page.getByLabel('Your question').fill('Name what you hear.');
  await page.getByRole('group', { name: 'Question type' }).getByRole('button', { name: 'Spoken answer' }).click();
  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  await page.locator('.sidebar-select').first().click();
  const languages = page.locator('.language-tabs');
  const artist = page.getByRole('button', { name: 'Artist', exact: true });
  const custom = page.getByRole('button', { name: 'Add part', exact: true });
  const remove = (n: number) => page.getByRole('button', { name: `Remove part ${n}` }).click();

  // A part added again starts without the translation of the removed one.
  await languages.getByRole('button', { name: /^EN/ }).click();
  await artist.click();
  await languages.getByRole('button', { name: /^PL/ }).click();
  await page.getByLabel(/Part 1: label/).fill('Wykonawca');
  await languages.getByRole('button', { name: /^EN/ }).click();
  await remove(1);
  await artist.click();
  await languages.getByRole('button', { name: /^PL/ }).click();
  await expect(page.getByLabel(/Part 1: label/)).toHaveValue('');

  // Removing and adding in turns used to give two parts one id, and with it one translation.
  await languages.getByRole('button', { name: /^EN/ }).click();
  await remove(1);
  for (let i = 0; i < 3; i += 1) await custom.click();
  await remove(1);
  await custom.click();
  await remove(1);
  await custom.click();
  await languages.getByRole('button', { name: /^PL/ }).click();
  await page.getByLabel(/Part 2: label/).fill('Druga');
  await expect(page.getByLabel(/Part 3: label/)).toHaveValue('');
});

test('the originals of equal accepted answers do not linger on the next question', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill('Equal answers');
  const write = async (question: string, answers: string[]) => {
    await page.getByLabel('Your question').fill(question);
    await page.locator('.kind-segmented').getByRole('button', { name: 'Short answer' }).click();
    for (const [index, answer] of answers.entries()) {
      if (index) await page.getByRole('button', { name: 'Add accepted answer' }).click();
      await page.getByRole('textbox', { name: `Accepted answer ${index + 1}` }).fill(answer);
    }
  };
  await write('First?', ['same', 'same', 'other']);
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await write('Second?', ['only']);
  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  await page.locator('.sidebar-select').first().click();
  await expect(page.locator('.translation-original-list span')).toHaveText(['same', 'same', 'other']);
  await page.locator('.sidebar-select').nth(1).click();
  await expect(page.locator('.translation-original-list span')).toHaveText(['only']);
  expect(errors).toEqual([]);
});
