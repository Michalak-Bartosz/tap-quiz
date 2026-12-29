import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openPhone, openQuiz, question, seedQuiz } from './helpers/room';

test('"Play again" brings the same Players back to the lobby with fresh scores', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const kuba = await joinPhone(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await expect(host.locator('.podium-page')).toBeVisible();
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.final-standing-row.is-you')).toContainText('Ola');

  await host.getByRole('button', { name: 'Play again' }).click();
  await expect(host.getByRole('button', { name: /Start game/ })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  for (const phone of [ola, kuba]) await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.answering-page')).toContainText('0 pts');
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.result-stats')).toContainText('#1 of 2', { timeout: 10_000 });
  await expect(ola.locator('.result-stats')).not.toContainText('2,0');
});

test('a Player who left at the podium is not carried into the next game', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Pick four?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  const kuba = await joinPhone(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await host.getByRole('button', { name: /End question/ }).click();
  // Kuba opens the podium from their own result, before the Host does, and leaves from it.
  await kuba.getByRole('button', { name: /See the podium/ }).click();
  await expect(kuba.locator('.player-podium')).toBeVisible();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await kuba.getByRole('button', { name: 'Back to join screen' }).click();
  await expect(kuba.locator('.join-page')).toBeVisible();

  await host.getByRole('button', { name: 'Play again' }).click();
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
});

test('an answer that never reached the Host is not sent into the next game', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

  // A link that is dead without knowing it: the tap goes nowhere, and the phone hears nothing of the end or the next game.
  type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.blackhole()));
  await ola.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await host.getByRole('button', { name: 'Play again' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  // The phone gives the silent link up after 15 s and reconnects once the network is back.
  await expect(ola.locator('.answering-page')).toContainText(/locked/i, { timeout: 30_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));

  // Back in the Room on the same question number of the new game: nothing is answered until Ola taps.
  await expect(ola.locator('.answering-page')).not.toContainText(/locked/i, { timeout: 25_000 });
  await ola.waitForTimeout(1500);
  await expect(host.locator('.stage-progress')).toHaveText(/0 (of|\/) ?2/);
  await expect(ola.locator('.answer-option.is-selected, .answer-option[aria-pressed="true"]')).toHaveCount(0);
});

test('a Player who buzzed in can buzz in on the same question of the next game', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Pick four?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30, delivery: 'buzzer' }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Kuba');

  for (const game of [1, 2]) {
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(ola.locator('.buzzer-button')).not.toHaveAttribute('aria-disabled', 'true', { timeout: 10_000 });
    await ola.locator('.buzzer-button').click();
    await expect(host.locator('.buzzer-holder'), `game ${game}`).toContainText('Ola has the floor');
    await ola.locator('.answer-option').filter({ hasText: '4' }).click();
    await host.getByRole('button', { name: /See final podium/ }).click();
    await host.getByRole('button', { name: 'Play again' }).click();
    await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  }
});

test('tiles ticked but never sent are not left ticked on the same question of the next game', async ({ context }) => {
  await seedQuiz(context, [{ id: 'a', text: 'Which are even?', kind: 'MULTI', options: ['2', '3', '4', '5'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], timeLimit: 30 }], { title: 'Again quiz' });
  const host = await openQuiz(context, 'Again quiz');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.answer-option[aria-pressed="true"]')).toHaveCount(1);

  type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.blackhole()));
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  await host.getByRole('button', { name: 'Play again' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toContainText(/locked/i, { timeout: 30_000 });
  await ola.evaluate(() => (window as unknown as Net).__tapquizMockNet.forEach((net) => net.restore()));

  await expect(ola.locator('.answering-page')).not.toContainText(/locked/i, { timeout: 25_000 });
  await expect(ola.locator('.answer-option[aria-pressed="true"]')).toHaveCount(0);
});

test('the lobby changes the quiz and the rules while the phones stay connected', async ({ context }) => {
  await context.addInitScript((quizzes) => {
    if (!localStorage.getItem('tapquiz_custom_quizzes_v1')) localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify(quizzes));
  }, ['First quiz', 'Second quiz'].map((title) => ({ storageId: title, quiz: { title, description: '', questions: [question(`${title} asks?`)] } })));
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  const host = await openQuiz(context, 'First quiz');
  // The way to another game stays on the screen, however long the standings are.
  await host.setViewportSize({ width: 1366, height: 768 });
  const link = await createRoom(host);
  const phones = [await joinPhone(context, link, 'Ola'), await joinPhone(context, link, 'Kuba')];
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const phone of phones) await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  const again = host.getByRole('button', { name: 'Play again' });
  await expect(again).toBeInViewport({ ratio: 1 });
  await again.click();

  await host.getByRole('button', { name: 'Change quiz' }).click();
  await host.getByRole('dialog').getByRole('button', { name: /Second quiz/ }).click();
  await expect(host.locator('.lobby-plan')).toContainText('Second quiz');

  await host.getByRole('button', { name: 'Change rules' }).click();
  await host.getByRole('dialog').getByRole('radio', { name: /Team up/ }).click();
  // With teams the rules are taller than a 720p window: they scroll, and the buttons stay on screen.
  await host.setViewportSize({ width: 1280, height: 720 });
  const apply = host.getByRole('dialog').getByRole('button', { name: 'Use these rules' });
  await expect(apply).toBeInViewport({ ratio: 1 });
  await apply.click();
  await expect(host.locator('.lobby-plan')).toContainText('3 teams');
  for (const phone of phones) await expect(phone.locator('.player-team-change')).toBeVisible({ timeout: 10_000 });

  // A reload of the Host keeps what the lobby was changed to.
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await expect(host.locator('.lobby-plan')).toContainText('Second quiz');
  await expect(host.locator('.lobby-plan')).toContainText('3 teams');
  for (const phone of phones) await expect(phone.locator('.player-connection-status')).toHaveAttribute('data-status', 'connected', { timeout: 30_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phones[0].locator('.answering-page')).toContainText('Second quiz asks?', { timeout: 15_000 });
});

test('rules that come with another quiz leave the Room’s approval of joins on', async ({ context }) => {
  await context.addInitScript((quizzes) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify(quizzes));
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ manualApproval: true, maxPlayers: 20 }));
  }, [{ title: 'First quiz' }, { title: 'Second quiz', suggestedRules: 'LESSON' }]
    .map((quiz) => ({ storageId: quiz.title, quiz: { ...quiz, description: '', questions: [question('2 + 2?')] } })));
  const host = await openQuiz(context, 'First quiz');
  const link = await createRoom(host);
  await host.getByRole('button', { name: 'Change quiz' }).click();
  await host.getByRole('dialog').getByRole('button', { name: /Second quiz/ }).click();
  await expect(host.locator('.lobby-plan')).toContainText('Lesson');

  const phone = await openPhone(context, link, 'Ola');
  await host.getByRole('button', { name: 'Accept' }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  expect(await host.evaluate(() => JSON.parse(localStorage.getItem('tapquiz_room_options_v1')!))).toMatchObject({ manualApproval: true, maxPlayers: 20 });
});
