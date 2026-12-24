import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';

/** Questions with several correct answers: the editor, a Room, the buzzer and Practice. */
const QUIZ = {
  title: 'Planets quiz', description: '',
  questions: [
    { id: 'm1', text: 'Which of these are planets?', kind: 'MULTI', options: ['Mars', 'The Moon', 'Venus', 'The Sun'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], timeLimit: 60 },
    { id: 'm2', text: 'Which of these are even?', kind: 'MULTI', options: ['Two', 'Three', 'Four'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], delivery: 'buzzer', timeLimit: 60 },
  ],
};

async function seed(context: BrowserContext) {
  await seedQuiz(context, QUIZ.questions, { title: QUIZ.title, rules: { autoEndWhenAllAnswered: false, shuffleAnswers: false } });
}

const tile = (page: Page, text: string) => page.locator('.answer-option').filter({ hasText: text });

test('Players pick every correct answer: all of them, part of them, or a wrong one', async ({ context }) => {
  await seed(context);
  const host = await openQuiz(context, 'Planets quiz');
  const link = await createRoom(host);
  const [ann, bob, cy] = [await joinPhone(context, link, 'Ann'), await joinPhone(context, link, 'Bob'), await joinPhone(context, link, 'Cy')];
  await host.getByRole('button', { name: /Start game/ }).click();

  await expect(host.locator('.stage-question .eyebrow')).toContainText('several are correct', { timeout: 10_000 });
  await expect(ann.getByText('PICK EVERY CORRECT ANSWER')).toBeVisible({ timeout: 10_000 });
  const send = ann.locator('.multi-send');
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await tile(ann, 'Mars').click();
  await tile(ann, 'The Moon').click();
  await tile(ann, 'The Moon').click();
  await tile(ann, 'Venus').click();
  await expect(tile(ann, 'The Moon')).toHaveAttribute('aria-pressed', 'false');
  // The send button stays on screen on a small phone.
  await expect(send).toBeInViewport({ ratio: 1 });
  await send.click();
  await expect(send).toHaveText('Answer sent');
  await expect(ann.locator('.answer-status')).toContainText('A, C');

  // A sent answer can be changed: one tick off is a new answer to send.
  await tile(bob, 'Mars').click();
  await tile(bob, 'The Sun').click();
  await bob.locator('.multi-send').click();
  await tile(bob, 'The Sun').click();
  await expect(bob.locator('.multi-send')).toHaveText('Update answer');
  await bob.locator('.multi-send').click();
  await tile(cy, 'Mars').click();
  await tile(cy, 'Venus').click();
  await tile(cy, 'The Sun').click();
  await cy.locator('.multi-send').click();
  await expect(host.getByText('Answered: 3 / 3')).toBeVisible();

  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ann.getByText('You got it')).toBeVisible({ timeout: 10_000 });
  await expect(bob.getByText('Partly right!')).toBeVisible();
  await expect(bob.getByText('Mars + Venus')).toBeVisible();
  await expect(cy.getByText('Not this one.').or(cy.locator('.result-mark.incorrect'))).toBeVisible();
  await expect(host.locator('.host-multi-list li')).toHaveText(['A Mars', 'C Venus']);
  const rows = host.locator('.distribution-row');
  await expect(rows.nth(0)).toContainText('3 (100%)');
  await expect(rows.nth(1)).toContainText('0 (0%)');
  await expect(rows.nth(3)).toContainText('1 (33%)');
  await expect(host.locator('.distribution-row.is-right')).toHaveCount(2);

  // On the buzzer the Player with the floor ticks and sends; only the complete set wins.
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(ann.locator('.buzzer-page')).toBeVisible({ timeout: 10_000 });
  await expect(ann.locator('.multi-send')).toBeHidden();
  await ann.locator('.buzzer-button').click();
  await expect(ann.getByText('Your turn: pick every correct answer!')).toBeVisible({ timeout: 10_000 });
  await tile(ann, 'Two').click();
  await ann.locator('.multi-send').click();
  await expect(bob.locator('.buzzer-button')).toHaveAttribute('aria-disabled', 'false', { timeout: 15_000 });
  await bob.locator('.buzzer-button').click();
  await tile(bob, 'Two').click();
  await tile(bob, 'Four').click();
  await bob.locator('.multi-send').click();
  await expect(bob.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.buzzer-summary')).toContainText('Bob');
});

test('Practice ticks with the number keys and Enter, and gives part of the points', async ({ page }) => {
  await seed(page.context());
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Planets quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.multi-answer')).toBeVisible();
  // A held key repeats: the tick must not flip back and forth.
  await page.keyboard.down('1');
  await page.keyboard.down('1');
  await page.keyboard.up('1');
  await expect(page.locator('.answer-option[aria-pressed="true"]')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Partly right!' })).toBeVisible();
  await expect(page.locator('.result-answers')).toContainText('Mars + Venus');
});

test('the editor marks several correct answers and asks for at least two', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz|New quiz|Create/i }).first().click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Mine');
  await page.getByRole('checkbox', { name: 'Several correct answers' }).check();
  await page.locator('#question-text, .question-editor textarea').first().fill('Which are fruit?');
  for (const [letter, text] of [['A', 'Apple'], ['B', 'Carrot']]) await page.getByRole('textbox', { name: `Answer ${letter}` }).fill(text);
  await page.getByRole('checkbox', { name: 'Mark as correct: A' }).check();
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.getByText('Mark at least two correct answers.').first()).toBeVisible();
  await page.getByRole('checkbox', { name: 'Mark as correct: B' }).check();
  // Looking at another type keeps the tick and the marks.
  await page.getByRole('button', { name: 'Short answer' }).click();
  await page.getByRole('button', { name: 'Multiple choice' }).click();
  await expect(page.getByRole('checkbox', { name: 'Several correct answers' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark as correct: B' })).toBeChecked();
  // Unticked it is an ordinary question with one answer, and ticking again brings both marks back.
  await page.getByRole('checkbox', { name: 'Several correct answers' }).uncheck();
  await expect(page.getByRole('radio', { name: 'Mark as correct: A' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Several correct answers' }).check();
  await expect(page.getByRole('checkbox', { name: 'Mark as correct: B' })).toBeChecked();
  // The "several" tick also has its own entry in the menu of question types.
  // On a phone the list of questions, and with it the menu, is a tab of its own.
  const listTab = page.locator('.studio-tabs .tab-list');
  if (await listTab.isVisible()) await listTab.click();
  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /Multiple answers/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Several correct answers' })).toBeChecked();
  await page.locator('.editor-head').getByRole('button', { name: 'Delete question' }).click();
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Mine' })).toBeVisible();
});
