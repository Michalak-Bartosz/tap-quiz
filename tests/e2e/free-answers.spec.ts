import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';

test('Players answer slider and short text questions', async ({ context }) => {
  await seedQuiz(context, [
    { id: 'sl', text: 'Pick the number nine', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 5, slider: { min: 0, max: 10, step: 1, correct: 9, tolerance: 1 } },
    { id: 'tx', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, timeLimit: 5, acceptedAnswers: ['Warsaw', 'Warszawa'] },
    { id: 'near', text: 'Pick fifty', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 5, slider: { min: 0, max: 100, step: 1, correct: 50, tolerance: 5, closeRange: 25 } },
  ], { title: 'Free quiz' });
  const host = await openQuiz(context, 'Free quiz');
  const link = await createRoom(host);

  const phone = await joinPhone(context, link, 'Ola');

  await host.getByRole('button', { name: /Start game/ }).click();
  const range = phone.locator('.slider-input');
  await expect(range).toBeVisible({ timeout: 10_000 });
  await range.fill('8'); // within the tolerance of 9
  await phone.getByRole('button', { name: 'Send value' }).click();
  await expect(phone.getByRole('button', { name: 'Value sent' })).toBeDisabled();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  await expect(host.locator('.correct-reveal')).toContainText('9');

  await host.getByRole('button', { name: /Next question/ }).click();
  const input = phone.locator('.text-answer-input');
  await expect(input).toBeVisible({ timeout: 10_000 });
  await input.fill('Kraków');
  await phone.getByRole('button', { name: 'Send answer' }).click();
  await input.fill('  WARSZAWA ');
  await phone.getByRole('button', { name: 'Update answer' }).click();
  await expect(phone.getByRole('button', { name: 'Answer sent' })).toBeDisabled();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  // One spelling on the screen; the other accepted ones only mark answers.
  await expect(host.locator('.correct-reveal')).toContainText('Warsaw');
  await expect(host.locator('.correct-reveal')).not.toContainText('Warszawa');

  // A near miss on a slider that pays for closeness: half way to the close range, so half the points of a hit.
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(range).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.answer-status')).toContainText('the closer you are');
  await range.fill('65');
  await phone.getByRole('button', { name: 'Send value' }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByRole('heading', { name: 'Close!' })).toBeVisible();
  // The Host counts the near miss apart from the hits and the misses.
  await expect(host.locator('.answer-distribution > [data-option="close"]')).toContainText('1 (100%)');
  await expect(phone.locator('.result-stats > div').first()).toContainText(/\+[2-5]\d\d/);
});

// The editor writes and reads a decimal comma in Polish, so the game has to show one too.
test('a Polish game shows slider numbers with a decimal comma', async ({ context }) => {
  await seedQuiz(context, [
    { id: 'half', text: 'Ile to połowa z pięciu?', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 60, slider: { min: 0.5, max: 4.5, step: 0.5, correct: 2.5, tolerance: 0.5 } },
  ], { title: 'Liczby', locale: 'pl' });
  const host = await context.newPage();
  await host.goto('./');
  await host.locator('.quiz-card').filter({ hasText: 'Liczby' }).locator('.quiz-select').click();
  await host.locator('.quiz-card.selected .quiz-launch').click();
  await host.getByRole('button', { name: 'Utwórz pokój' }).click();
  const link = await host.locator('.link-field').first().inputValue();
  const phone = await joinPhone(context, link, 'Ola', { nameLabel: 'Twoje imię', joinLabel: /Dołącz/ });

  await host.locator('.lobby-start .button-primary').click();
  await expect(host.locator('.host-slider-range')).toHaveText('0,54,5');
  await expect(phone.locator('.slider-bounds')).toHaveText('0,54,5');
  await phone.locator('.slider-input').fill('3'); // the fourth step from 0,5
  await expect(phone.locator('.slider-value')).toHaveText('2');
  await phone.locator('.slider-input').fill('2');
  await expect(phone.locator('.slider-value')).toHaveText('1,5');
  await phone.locator('.answer-send, .slider-answer button').first().click();
  await expect(phone.locator('.answer-status')).toContainText('1,5');
  await host.locator('.host-stage').getByRole('button', { name: 'Zakończ pytanie' }).click();
  await expect(host.locator('.correct-reveal')).toContainText('2,5 (±0,5)');
  await expect(phone.locator('.result-page')).toContainText('1,5');
  await expect(phone.locator('.result-page')).toContainText('2,5');
});

test('the editor builds slider and short answer questions and flags bad settings', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();

  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /Number slider/ }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('How many legs has a spider?');
  await page.getByLabel('Correct value').fill('8');
  await page.getByLabel('Tolerance (±)').fill('1');
  const preview = page.locator('.studio-preview');
  await preview.getByRole('button', { name: 'Player phone' }).click();
  await expect(preview.locator('.slider-input')).toBeVisible();
  // Three steps of a tenth are not quite 0.3 to a computer: the preview shows the value a Player would see.
  await page.getByLabel('Maximum', { exact: true }).fill('0.6');
  await page.getByLabel('Step', { exact: true }).fill('0.1');
  await expect(preview.locator('.slider-value')).toHaveText('0.3');
  await page.getByLabel('Maximum', { exact: true }).fill('100');
  await page.getByLabel('Step', { exact: true }).fill('1');
  // Points for closeness are off until asked for, then offer a quarter of the slider.
  const farLimit = page.getByRole('textbox', { name: 'No points from (±)' });
  await expect(farLimit).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Points for being close' }).check();
  await expect(farLimit).toHaveValue('25');
  await farLimit.fill('1');
  await expect(page.getByRole('alert').filter({ hasText: /closeness/i }).first()).toBeVisible();
  await page.getByRole('checkbox', { name: 'Points for being close' }).uncheck();
  await expect(farLimit).toHaveCount(0);
  // A correct value off the step grid is reported next to the answers.
  await page.getByLabel('Step', { exact: true }).fill('3');
  await expect(page.getByRole('alert').filter({ hasText: /slider|step/i }).first()).toBeVisible();
  await page.getByLabel('Step', { exact: true }).fill('1');

  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /Short answer/ }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('Capital of France?');
  await page.getByRole('textbox', { name: 'Accepted answer 1' }).fill('Paris');
  await page.getByRole('button', { name: /Add accepted answer/ }).click();
  await page.getByRole('textbox', { name: 'Accepted answer 2' }).fill('Paryż');
  await expect(page.locator('.sidebar-item')).toHaveCount(3);
  // Switching kind drops the free-form fields so the question stays valid.
  await page.getByRole('button', { name: 'Multiple choice' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Answer A' })).toBeVisible();
});
