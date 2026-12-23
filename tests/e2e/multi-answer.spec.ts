import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/** Questions with several correct answers: the editor, a Room, the buzzer and Practice. */
const QUIZ = {
  title: 'Planets quiz', description: '',
  questions: [
    { id: 'm1', text: 'Which of these are planets?', kind: 'MULTI', options: ['Mars', 'The Moon', 'Venus', 'The Sun'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], timeLimit: 60 },
    { id: 'm2', text: 'Which of these are even?', kind: 'MULTI', options: ['Two', 'Three', 'Four'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], delivery: 'buzzer', timeLimit: 60 },
  ],
};

async function seed(context: BrowserContext) {
  await context.addInitScript((quiz) => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, shuffleAnswers: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'planets', quiz }]));
  }, QUIZ);
}

async function join(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

const tile = (page: Page, text: string) => page.locator('.answer-option').filter({ hasText: text });

test('Players pick every correct answer: all of them, part of them, or a wrong one', async ({ context }) => {
  await seed(context);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Planets quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const [ann, bob, cy] = [await join(context, link, 'Ann'), await join(context, link, 'Bob'), await join(context, link, 'Cy')];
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
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Partly right!' })).toBeVisible();
  await expect(page.locator('.result-answers')).toContainText('Mars + Venus');
});

test('the editor marks several correct answers and asks for at least two', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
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
