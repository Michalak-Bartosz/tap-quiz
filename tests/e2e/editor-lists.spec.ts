import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { storedLibrary } from './fixtures';

const prompt = (page: Page) => page.getByRole('textbox', { name: 'Your question' });
const rows = (page: Page) => page.locator('.sidebar-select strong');
const answers = (page: Page) => page.getByRole('region', { name: 'Answers' }).getByRole('textbox');

const values = (page: Page) => answers(page).evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));

async function saved(page: Page) {
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Lists quiz' })).toBeVisible();
  return (await storedLibrary(page)).find((entry) => entry.quiz.title === 'Lists quiz')!.quiz;
}

async function chooseKind(page: Page, kind: string) {
  await page.getByRole('group', { name: 'Question type' }).getByRole('button', { name: kind, exact: true }).click();
}

async function threeQuestions(page: Page) {
  for (const [index, text] of ['Alpha?', 'Beta?', 'Gamma?'].entries()) {
    if (index) await page.getByRole('button', { name: 'Add question', exact: true }).click();
    await prompt(page).fill(text);
    await answers(page).nth(0).fill('Yes');
    await answers(page).nth(1).fill('No');
  }
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Lists quiz');
});

test('questions are dragged into another place in the list', async ({ page }) => {
  await threeQuestions(page);
  const item = (index: number) => page.locator('.sidebar-item').nth(index);
  await item(2).dragTo(item(0));
  await expect(rows(page)).toHaveText(['Gamma?', 'Alpha?', 'Beta?']);
  await item(0).dragTo(item(2));
  await expect(rows(page)).toHaveText(['Alpha?', 'Beta?', 'Gamma?']);
  expect((await saved(page)).questions.map((question) => question.text)).toEqual(['Alpha?', 'Beta?', 'Gamma?']);
});

test('the keyboard moves a question several places and keeps the focus on it', async ({ page }) => {
  await threeQuestions(page);
  const select = page.locator('.sidebar-select');
  await select.nth(2).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(select.nth(0)).toBeFocused();
  // The focused question moves, not the selected one, and can be moved again at once.
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect(rows(page)).toHaveText(['Beta?', 'Alpha?', 'Gamma?']);
  await expect(select.nth(1)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect(rows(page)).toHaveText(['Beta?', 'Gamma?', 'Alpha?']);
  await expect(select.nth(2)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(rows(page)).toHaveText(['Alpha?', 'Beta?', 'Gamma?']);
  await expect(select.nth(0)).toBeFocused();
});

test('answers are added and removed, and the correct one stays correct', async ({ page }) => {
  await prompt(page).fill('Which?');
  await answers(page).nth(0).fill('one');
  await answers(page).nth(1).fill('two');
  for (const text of ['three', 'four']) {
    await page.getByRole('button', { name: 'Add answer option' }).click();
    await expect(answers(page).last()).toBeFocused();
    await page.keyboard.type(text);
  }
  await expect(page.getByRole('button', { name: 'Add answer option' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Mark as correct: C' }).check();
  await page.getByRole('button', { name: 'Remove answer 1' }).click();
  await expect(page.getByRole('radio', { name: 'Mark as correct: B' })).toBeChecked();
  const quiz = await saved(page);
  expect(quiz.questions[0]).toMatchObject({ options: ['two', 'three', 'four'], correctOptionIndex: 1 });
});

test('items to order move with the arrows, by dragging and from the keyboard', async ({ page }) => {
  await prompt(page).fill('Order these');
  await chooseKind(page, 'Put in order');
  await answers(page).nth(0).fill('first');
  await answers(page).nth(1).fill('second');
  for (const text of ['third', 'fourth']) {
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.keyboard.type(text);
  }
  await page.getByRole('button', { name: 'Move item down 1' }).click();
  expect(await values(page)).toEqual(['second', 'first', 'third', 'fourth']);
  await page.getByRole('button', { name: 'Move item up 2' }).click();
  expect(await values(page)).toEqual(['first', 'second', 'third', 'fourth']);
  // Pressing Enter again moves the same item on: the focus follows it.
  await page.getByRole('button', { name: 'Move item up 4' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  expect(await values(page)).toEqual(['first', 'fourth', 'second', 'third']);
  await page.locator('.order-row').nth(3).locator('.order-grip').dragTo(page.locator('.order-row').nth(0).locator('.option-letter'));
  expect(await values(page)).toEqual(['third', 'first', 'fourth', 'second']);
  await page.getByRole('button', { name: 'Remove answer 1' }).click();
  expect((await saved(page)).questions[0].options).toEqual(['first', 'fourth', 'second']);
});

test('a typed answer can have several accepted spellings', async ({ page }) => {
  await prompt(page).fill('Capital of Poland?');
  await chooseKind(page, 'Short answer');
  await page.getByRole('textbox', { name: 'Accepted answer 1' }).fill('Warsaw');
  for (const text of ['Warszawa', 'Varsovie']) {
    await page.getByRole('button', { name: 'Add accepted answer' }).click();
    await page.keyboard.type(text);
  }
  await page.getByRole('button', { name: 'Remove accepted answer 2' }).click();
  expect((await saved(page)).questions[0].acceptedAnswers).toEqual(['Warsaw', 'Varsovie']);
});

test('the parts of a spoken answer are added and removed', async ({ page }) => {
  await prompt(page).fill('Name the song');
  await chooseKind(page, 'Spoken answer');
  await page.getByRole('button', { name: 'Artist', exact: true }).click();
  await page.getByRole('textbox', { name: 'Correct answer 1' }).fill('Queen');
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await page.getByRole('textbox', { name: 'Correct answer 2' }).fill('Innuendo');
  await page.getByRole('button', { name: 'Add part' }).click();
  await page.getByRole('textbox', { name: 'Label 3' }).fill('Year');
  await page.getByRole('textbox', { name: 'Correct answer 3' }).fill('1991');
  await page.getByRole('button', { name: 'Remove part 2' }).click();
  await expect(page.getByRole('button', { name: 'Title', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add part' }).click();
  await page.getByRole('textbox', { name: 'Label 3' }).fill('Album');
  await page.getByRole('textbox', { name: 'Correct answer 3' }).fill('Innuendo');
  const parts = (await saved(page)).questions[0].parts!;
  expect(parts.map((part) => [part.label, part.value])).toEqual([['Artist', 'Queen'], ['Year', '1991'], ['Album', 'Innuendo']]);
  expect(new Set(parts.map((part) => part.id)).size).toBe(3);
});

test('Alt and an arrow walk the questions, starting with the first one from the quiz details', async ({ page }) => {
  await threeQuestions(page);
  await page.locator('.sidebar-details').click();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(prompt(page)).toHaveValue('Alpha?');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(prompt(page)).toHaveValue('Beta?');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(prompt(page)).toHaveValue('Alpha?');
});

test('a row of the question list keeps its height when its buttons show under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  const list = page.getByRole('navigation', { name: 'Questions' });
  await list.getByRole('button', { name: 'Add question' }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('Which planet of the solar system has the most moons known today?');
  await list.getByRole('button', { name: 'Add question' }).click();
  const rows = list.getByRole('listitem');
  const heights = () => rows.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().height)));
  await page.mouse.move(0, 0);
  const before = await heights();
  // The first two rows are not selected: their buttons only show under the pointer.
  for (const row of [0, 1]) {
    await rows.nth(row).hover();
    await expect(rows.nth(row).getByRole('button', { name: /Duplicate/ })).toBeVisible();
    expect(await heights()).toEqual(before);
  }
});
