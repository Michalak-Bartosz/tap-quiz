import { expect, test } from '@playwright/test';

test('Players answer slider and short text questions', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'free-quiz',
      quiz: {
        title: 'Free quiz', description: '',
        questions: [
          { id: 'sl', text: 'Pick the number nine', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 5, slider: { min: 0, max: 10, step: 1, correct: 9, tolerance: 1 } },
          { id: 'tx', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, timeLimit: 5, acceptedAnswers: ['Warsaw', 'Warszawa'] },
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
});
