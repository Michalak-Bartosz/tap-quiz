import { expect, test } from '@playwright/test';

test('Host screens hand keyboard focus to their heading and results are reachable by Tab', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'kb-quiz',
      quiz: { title: 'Keyboard quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Keyboard quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(host.locator('h1:focus')).toBeVisible();
  await host.getByRole('button', { name: /Create Room/ }).click();
  await expect(host.locator('h1:focus')).toHaveText(/Bring your people in/);
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.roster-player')).toHaveCount(1);

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('h1:focus')).toHaveText(/The Room is playing/);
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('h1:focus')).toBeVisible();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('h1:focus')).toHaveText(/What a finish/);

  // The result downloads are a lazy chunk: wait for it, or Tab can run past the last button before it exists.
  await expect(host.getByRole('button', { name: /Full results \(JSON\)/ })).toBeVisible();

  // Reduced motion shows the podium at once.
  await expect(host.locator('.podium-card.place-1')).toHaveCSS('animation-delay', '0s');
  for (const name of [/Export this quiz/, /Share podium image/, /^End/, /Play again/, /Results \(CSV/, /Full results \(JSON\)/]) {
    await host.keyboard.press('Tab');
    await expect(host.getByRole('button', { name }), 'focus order').toBeFocused();
  }
  await context.close();
});
