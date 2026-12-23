import { expect, test } from '@playwright/test';

test('Players answer slider and short text questions', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'free-quiz',
      quiz: {
        title: 'Free quiz', description: '',
        questions: [
          { id: 'sl', text: 'Pick the number nine', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 5, slider: { min: 0, max: 10, step: 1, correct: 9, tolerance: 1 } },
          { id: 'tx', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, timeLimit: 5, acceptedAnswers: ['Warsaw', 'Warszawa'] },
          { id: 'near', text: 'Pick fifty', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 5, slider: { min: 0, max: 100, step: 1, correct: 50, tolerance: 5, closeRange: 25 } },
        ],
      },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Free quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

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
  await expect(host.locator('.correct-reveal')).toContainText('Warsaw / Warszawa');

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

test('the editor builds slider and short answer questions and flags bad settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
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
