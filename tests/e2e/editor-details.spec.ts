import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { storedLibrary } from './fixtures';

const prompt = (page: Page) => page.getByRole('textbox', { name: 'Your question' });
const details = (page: Page) => page.locator('.sidebar-details');
const form = (page: Page) => page.locator('.translation-form');
const tab = (page: Page, name: string) => page.locator('.language-tab').filter({ hasText: name });

async function saved(page: Page) {
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Details quiz' })).toBeVisible();
  return (await storedLibrary(page)).find((entry) => entry.quiz.title === 'Details quiz')!.quiz as any;
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Details quiz');
});

test('the quiz page: description, suggested rules and the icon by category', async ({ page }) => {
  await prompt(page).fill('Which?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('one');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('two');
  await details(page).click();
  await page.getByRole('textbox', { name: /^Short description/ }).fill('All about details.');
  const rules = page.getByRole('group', { name: 'Suggested room rules' });
  const first = rules.getByRole('button').nth(1);
  await first.click();
  await expect(page.locator('.rules-summary')).not.toBeEmpty();
  await rules.getByRole('button', { name: /None/ }).click();
  await expect(page.locator('.rules-summary')).toBeEmpty();
  const all = await page.locator('.quiz-icon-option').count();
  await page.locator('.icon-category-tabs').getByRole('button', { name: 'Nature' }).click();
  const nature = await page.locator('.quiz-icon-option').count();
  expect(nature).toBeGreaterThan(0);
  expect(nature).toBeLessThan(all);
  await page.locator('.quiz-icon-option').first().click();
  await expect(page.locator('.quiz-icon-option').first()).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.icon-category-tabs').getByRole('button').first().click();
  await expect(page.locator('.quiz-icon-option')).toHaveCount(all);
  const quiz = await saved(page);
  expect(quiz.description).toBe('All about details.');
  expect(quiz.suggestedRules).toBeUndefined();
  expect(quiz.icon).toBeTruthy();
});

test('each problem in the list leads to its question', async ({ page }) => {
  await prompt(page).fill('A complete question?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('one');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('two');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  const summary = page.locator('.issue-summary');
  await expect(summary).toBeVisible();
  await page.locator('.sidebar-select').first().click();
  await summary.getByRole('button', { name: /Question 2: Question text/ }).click();
  await expect(prompt(page)).toBeFocused();
  await expect(page.locator('.sidebar-select').nth(1)).toHaveAttribute('aria-current', 'true');
  await summary.getByRole('button', { name: /title/i }).first().click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toBeFocused();
});

test('a translation covers the description, spoken-answer parts and accepted spellings, and can be removed', async ({ page }) => {
  await prompt(page).fill('Name the song');
  await page.getByRole('group', { name: 'Question type' }).getByRole('button', { name: 'Spoken answer' }).click();
  await page.getByRole('button', { name: 'Artist', exact: true }).click();
  await page.getByRole('textbox', { name: 'Correct answer 1' }).fill('Queen');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await prompt(page).fill('Capital of Poland?');
  await page.getByRole('group', { name: 'Question type' }).getByRole('button', { name: 'Short answer' }).click();
  await page.getByRole('textbox', { name: 'Accepted answer 1' }).fill('Warsaw');
  await details(page).click();
  await page.getByRole('textbox', { name: /^Short description/ }).fill('Music and places.');

  await page.getByRole('button', { name: /Add translation: Polish/ }).click();
  await details(page).click();
  await form(page).getByRole('textbox').nth(0).fill('Szczegóły');
  await form(page).getByRole('textbox').nth(1).fill('Muzyka i miejsca.');
  await page.locator('.sidebar-select').first().click();
  await form(page).getByRole('textbox', { name: /^Question/ }).fill('Podaj tytuł');
  await form(page).getByRole('textbox', { name: /^Part 1: label/ }).fill('Wykonawca');
  await expect(tab(page, 'Polish')).toContainText('/');
  await form(page).getByRole('textbox', { name: /^Part 1: correct answer/ }).fill('Queen');
  await page.locator('.sidebar-select').nth(1).click();
  await form(page).getByRole('textbox', { name: /^Question/ }).fill('Stolica Polski?');
  await form(page).getByRole('button', { name: /Add/ }).click();
  await form(page).getByRole('textbox', { name: /1$/ }).fill('Warszawa');
  await form(page).getByRole('button', { name: /Add/ }).click();
  await form(page).getByRole('button', { name: /Remove/ }).last().click();
  // Everything is filled in: the tab says so with a tick instead of a count.
  await expect(tab(page, 'Polish')).not.toContainText('/');

  await tab(page, 'English').click();
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Details quiz' })).toBeVisible();
  const [entry] = await storedLibrary(page);
  const quiz = entry.quiz as any;
  const [song, capital] = quiz.questions;
  expect(quiz.translations.pl.description).toBe('Muzyka i miejsca.');
  expect(quiz.translations.pl.questions[song.id].parts).toEqual({ [song.parts[0].id]: { label: 'Wykonawca', value: 'Queen' } });
  expect(quiz.translations.pl.questions[capital.id].acceptedAnswers).toEqual(['Warszawa']);

  await page.getByRole('button', { name: 'Edit quiz: Details quiz' }).click();
  await tab(page, 'Polish').click();
  await page.locator('.language-status').getByRole('button').click();
  await expect(tab(page, 'Polish')).toHaveClass(/language-add/);
  await page.locator('.toast-item').getByRole('button', { name: 'Undo' }).click();
  await expect(tab(page, 'Polish')).not.toHaveClass(/language-add/);
  await tab(page, 'Polish').click();
  await page.locator('.language-status').getByRole('button').click();
  expect((await saved(page)).translations).toBeUndefined();
});

test('the language list closes on an outside click and keeps the choice', async ({ page }) => {
  await details(page).click();
  const language = page.locator('.base-language-field .select-trigger');
  const before = await language.textContent();
  await language.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.getByRole('textbox', { name: /^Short description/ }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(language).toHaveText(before!);
});

test('the fixed true and false answers follow the language of the quiz', async ({ page }) => {
  await prompt(page).fill('Is it?');
  await page.locator('.kind-segmented').getByRole('button', { name: 'True / False' }).click();
  await expect(page.locator('.tf-text')).toHaveText(['True', 'False']);
  await details(page).click();
  await page.locator('.base-language-field .select-trigger').click();
  await page.getByRole('option', { name: 'Polish' }).click();
  await page.locator('.sidebar-select').first().click();
  await expect(page.locator('.tf-text')).toHaveText(['Prawda', 'Fałsz']);
  // Picked again in a Polish quiz, with the app in English, they are still Polish.
  await page.locator('.kind-segmented').getByRole('button', { name: 'Multiple choice' }).click();
  await page.locator('.kind-segmented').getByRole('button', { name: 'True / False' }).click();
  await expect(page.locator('.tf-text')).toHaveText(['Prawda', 'Fałsz']);
  expect((await saved(page)).questions[0].options).toEqual(['Prawda', 'Fałsz']);
});
