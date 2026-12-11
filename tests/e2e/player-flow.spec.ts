import { expect, test } from '@playwright/test';

test('a Player joins, answers and sees the round result from a phone-sized screen', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      const question = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 5 });
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
        storageId: 'phone-quiz',
        quiz: { title: 'Phone quiz', description: '', questions: [question('2 + 2?'), question('1 + 3?')] },
      }]));
    }
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Phone quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await expect(phone.getByText('Saved game')).toHaveCount(0);
  await expect(phone.locator('.join-room-info')).toContainText('Phone quiz');
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-option.is-selected .answer-option-mark')).toBeVisible();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  await expect(phone.locator('.result-stats')).toContainText('#1 of 1');

  // Second and last question, then the Player reaches the final podium.
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 60_000 });
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await phone.getByRole('button', { name: /See the podium/ }).click({ timeout: 3000 }).catch(() => undefined);
  await expect(phone.locator('.player-podium')).toBeVisible();
  await expect(phone.locator('.player-self-score')).toContainText('pts');
  await phone.getByRole('button', { name: /Back to join|Back/ }).last().click();
  await expect(phone.locator('.join-page')).toBeVisible();
});

test('keeps a saved Player session and reports a clear error when no Host answers in the Room', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000',
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  });
  await page.reload();
  // An idle saved session is offered from the library; one tap resumes it and ends in a clear error.
  await page.getByRole('button', { name: /Return to Room/ }).click();
  await expect(page.getByRole('alert')).toContainText('No Host answered in this Room', { timeout: 30_000 });
  // A timeout is not proof the Room is gone, so the saved session must survive for a retry.
  expect(await page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).not.toBeNull();
});

test('leaving a Room needs a second tap so a stray touch cannot drop the Player', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'leave-quiz',
      quiz: { title: 'Leave quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 5 }] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Leave quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await phone.getByRole('button', { name: 'Leave Room' }).click();
  await expect(phone.getByRole('button', { name: 'Tap again to leave' })).toBeVisible();
  await expect(phone.locator('.player-waiting')).toBeVisible();
  await phone.getByRole('button', { name: 'Tap again to leave' }).click();
  await expect(phone.locator('.library-page')).toBeVisible();
});

test('a long question is shown in full on a small phone, not cut off with an ellipsis', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'long-quiz',
      quiz: { title: 'Long quiz', description: '', questions: [{
        id: 'long', text: 'Which of the following statements about the long and winding history of the river that crosses the old town is correct, according to the oldest surviving chronicle?',
        options: ['One', 'Two'], correctOptionIndex: 0, timeLimit: 30 }] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Long quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 320, height: 568 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();
  const question = phone.locator('.player-question-text');
  await expect(question).toBeVisible({ timeout: 10_000 });
  const fits = await question.evaluate((el) => el.scrollHeight <= el.clientHeight + 1 || getComputedStyle(el).overflowY === 'auto');
  expect(fits).toBe(true);
  expect(await question.evaluate((el) => getComputedStyle(el).webkitLineClamp)).toBe('none');
});
