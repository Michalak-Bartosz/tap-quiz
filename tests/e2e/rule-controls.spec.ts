import { expect, test, type Page } from '@playwright/test';
import { choose, useEnglish } from './helpers/app';

const card = (page: Page) => page.locator('.quiz-card').filter({ hasText: 'Rules quiz' });
const stored = (page: Page, key: string) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), key);

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  // A quiz that suggests no rules: a suggestion would replace the remembered ones.
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    const question = (text: string) => ({ id: text, text, options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'rules-quiz', quiz: { title: 'Rules quiz', description: '', questions: [question('2 + 2?'), question('3 + 1?')] } }]));
  });
  await page.goto('/');
  await card(page).locator('.quiz-select').click();
});

test('every rule of the Host setup is remembered with the Room that is made', async ({ page }) => {
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.locator('.room-advanced > summary').click();
  const rules = page.locator('.room-advanced-body');
  await choose(rules, 'Time per question', '45 s for every question');
  await choose(rules, 'Who answers', 'One Player at a time');
  await rules.getByLabel('The correct answerer picks the next Player').check();
  // The showdown is only offered when there are lives to lose.
  await expect(rules.getByText('Buzzer showdown', { exact: true })).toHaveCount(0);
  await choose(rules, 'Lives per Player', '3');
  await choose(rules, 'Buzzer showdown', 'When 2 Players are left');
  await choose(rules, 'Penalty for a wrong answer on the buzzer', '50% of the question\'s points');
  await choose(rules, 'Penalty for a wrong answer', '25% of the question\'s points');
  await choose(rules, 'Game ends at', /^\d[\d\s,.]* points$/);
  await expect(page.locator('.room-advanced > summary')).toContainText('Custom');

  // Everyone at once has nobody to nominate and no buzzer penalty.
  await choose(rules, 'Who answers', 'Everyone at once');
  await expect(rules.getByLabel('The correct answerer picks the next Player')).toHaveCount(0);
  await expect(rules.getByText('Penalty for a wrong answer on the buzzer')).toHaveCount(0);
  await choose(rules, 'Who answers', 'One Player at a time');
  await expect(rules.getByLabel('The correct answerer picks the next Player')).toBeChecked();

  // The rules are remembered once a Room is made with them.
  await page.getByRole('button', { name: /Create Room/ }).click();
  await expect(page.getByRole('textbox', { name: 'Your room link' })).toBeVisible();
  const saved = await stored(page, 'tapquiz_room_options_v1');
  expect(saved).toMatchObject({ timeLimitOverride: 45, turn: 'single', nominate: true, lives: 3, buzzerFrom: 2, buzzerPenalty: 0.5, wrongPenalty: 0.25, targetScore: 3000 });
});

test('a listbox works from the keyboard: arrows, typing, Escape and Tab', async ({ page }) => {
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.locator('.room-advanced > summary').click();
  const rules = page.locator('.room-advanced-body');
  const who = rules.locator('.field-label', { has: page.getByText('Who answers', { exact: true }) }).locator('.select-trigger');
  await who.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(who).toContainText('First to buzz in');
  await expect(who).toBeFocused();
  // Typing on the closed field jumps to the option that starts with the letters.
  await page.keyboard.type('ever');
  await expect(who).toContainText('Everyone at once');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  await expect(who).toContainText('Everyone at once');
  await expect(who).toBeFocused();
  await page.keyboard.press(' ');
  await expect(page.getByRole('listbox')).toBeFocused();
  await page.keyboard.type('one');
  await page.keyboard.press(' ');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(who).toContainText('One Player at a time');
  // Tab closes the list and goes on to the next control, not to the end of the page.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(rules.locator(':focus')).toHaveCount(1);
});

test('the solo rules change the saved practice rules', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Practice solo: Rules quiz' }).click();
  const rules = page.locator('.room-advanced-body');
  await choose(rules, 'Time per question', '30 s for every question');
  await choose(rules, 'Lives', '2');
  await choose(rules, 'Penalty for a wrong answer', '50% of the question\'s points');
  await choose(rules, 'Game ends at', /^\d[\d\s,.]* points$/);
  await rules.getByLabel('Countdown timer').uncheck();
  // Without a countdown there is no time to set.
  await expect(rules.getByText('Time per question', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.reload();
  await card(page).getByRole('button', { name: 'Practice solo: Rules quiz' }).click();
  await expect(rules.getByLabel('Countdown timer')).not.toBeChecked();
  await expect(rules.getByRole('button', { name: /50% of the question/ })).toBeVisible();
});
