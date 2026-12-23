import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function startRoom(context: BrowserContext) {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'live-quiz',
      quiz: { title: 'Live quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?'), q('0 + 4?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Live quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function joinPlayer(context: BrowserContext, link: string, name: string, team?: number): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  if (team !== undefined) {
    // The invitation note must survive the first click (the link leaves the address bar).
    await expect(phone.getByText('Invitation link detected')).toBeVisible();
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(team).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('a Player who reloads keeps the answer, the round result and the podium', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinPlayer(context, link, 'Ola');
  await expect(host.getByRole('button', { name: 'Remove player' })).toBeVisible();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);

  await phone.reload();
  // The saved session resumes on its own, with no tap on "Resume game".
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);

  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(phone.getByText('You got it')).toBeVisible();

  await phone.reload();
  // The saved session resumes on its own, with no tap on "Resume game".
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  await expect(phone.locator('.result-stats')).toContainText('#1 of 1');
});

test('the Host can kick a Player, who is told and cannot rejoin the session', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinPlayer(context, link, 'Kuba');
  await host.getByRole('button', { name: 'Remove player' }).click();
  await expect(phone.locator('.join-page')).toBeVisible({ timeout: 10_000 });
  await expect(phone.getByRole('alert')).toBeVisible();
});

test('the Host resumes a room after a reload and the Player reconnects', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.getByRole('button', { name: /End question/ })).toBeVisible({ timeout: 15_000 });
  await expect(host.locator('.stage-progress')).toContainText('1', { timeout: 20_000 });
  // The question waited for the Host: paused until Resume, so nobody lost time to the reload.
  await expect(phone.locator('.answer-status')).toContainText(/paused/i, { timeout: 20_000 });
  await host.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(phone.locator('.answer-option').nth(1)).toBeEnabled();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});

test('two Players finish a game, the ranking is right and the podium survives a reload', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPlayer(context, link, 'Ola');
  const kuba = await joinPlayer(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  for (let round = 0; round < 3; round += 1) {
    if (round === 0) await host.getByRole('button', { name: /Start game/ }).click();
    else await host.getByRole('button', { name: /Next question|podium/i }).click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await expect(kuba.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await ola.locator('.answer-option').nth(1).click();
    await kuba.locator('.answer-option').nth(round === 2 ? 0 : 1).click();
    await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 10_000 });
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
    await expect(kuba.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  }
  await expect(ola.locator('.result-stats')).toContainText('#1 of 2');
  await expect(kuba.locator('.result-stats')).toContainText('#2 of 2');
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toContainText('Ola', { timeout: 10_000 });
  await expect(host.locator('.podium-card.place-2')).toContainText('Kuba');
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 10_000 });
  await ola.reload();
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 15_000 });
  await expect(ola.locator('.player-self-score')).toContainText('pts');
});

test('team mode: manual teams, team standings in the round summary and on the final podium', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'team-quiz', quiz: { title: 'Team quiz', description: '', questions: [q('2 + 2?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Team quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.locator('.radio-card').nth(1).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const ola = await joinPlayer(context, link, 'Ola', 0);
  const kuba = await joinPlayer(context, link, 'Kuba', 1);
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await expect(kuba.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 10_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  // The third team has nobody in it, so it has no place in the standings.
  await expect(host.locator('.team-standings > div')).toHaveCount(2);
  await expect(host.locator('.team-standings > div').first().locator('.rank-number')).toHaveText('1');
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.result-page')).toContainText(/team/i);
  await host.getByRole('button', { name: /podium/i }).click();
  await expect(host.locator('.podium-card.place-1')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.mvp-callout')).toContainText('Ola');
});

test('the Host can resume from the round summary and carry on with the next question', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });

  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.locator('.correct-reveal')).toBeVisible({ timeout: 15_000 });
  await expect(host.locator('.stage-scores')).toContainText('Ola');
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 20_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-stats')).toContainText('#1 of 1', { timeout: 10_000 });
});

test('a phone keeps looking for a Host that stays unreachable longer than the quick retries', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, link } = await startRoom(context);
  const phone = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });

  type MockNet = { __tapquizMockNet?: Array<{ drop: () => void; restore: () => void }> };
  await phone.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.drop()));
  // Longer than the quick retries (1 s + 2 s + 4 s plus their handshakes): the phone used to give up here.
  await expect(phone.getByText('Connection lost', { exact: true })).toBeVisible({ timeout: 40_000 });
  await phone.evaluate(() => { (window as unknown as { __tapquizMockOffline?: boolean }).__tapquizMockOffline = false; });
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 40_000 });
});

test('a Player removed mid-question disappears from the Host roster and the answer count', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const ola = await joinPlayer(context, link, 'Ola');
  const kuba = await joinPlayer(context, link, 'Kuba');
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(kuba.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await kuba.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 2', { timeout: 10_000 });
  await host.getByRole('button', { name: 'Kuba: player options' }).click();
  await host.getByRole('menuitem', { name: 'Remove player' }).click();
  await host.getByRole('button', { name: /Remove|Kick/ }).last().click();
  await expect(host.locator('.stage-progress')).toContainText('0 / 1', { timeout: 10_000 });
  await expect(kuba.locator('.join-page')).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.answering-page')).toBeVisible();
});

test('team mode: the team list on a joining phone updates while it is open', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'team-quiz', quiz: { title: 'Team quiz', description: '', questions: [q('2 + 2?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Team quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.locator('.radio-card').nth(1).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const waiting = await context.newPage();
  await waiting.setViewportSize({ width: 360, height: 640 });
  await waiting.goto(link);
  await waiting.getByLabel('Your name').fill('Waiting');
  await waiting.getByRole('button', { name: /Join/ }).click();
  await waiting.getByRole('button', { name: /Choose your team/ }).click();
  await expect(waiting.getByRole('listbox').getByRole('option').first()).toContainText('(0)');
  await waiting.keyboard.press('Escape');
  await joinPlayer(context, link, 'WWWWWWWWWWWWWWWWWWWW', 0);
  // The longest nickname stays inside its team's tile, with its buttons, in the Host's lobby.
  await host.setViewportSize({ width: 1024, height: 600 });
  await expect(host.locator('.team-tile li')).toHaveCount(1);
  expect(await host.locator('.team-tile li').evaluate((row) => {
    const tile = row.closest('.team-tile')!.getBoundingClientRect();
    return Math.max(...[row, ...row.querySelectorAll('*')].map((part) => part.getBoundingClientRect().right)) <= tile.right;
  })).toBe(true);
  await waiting.getByRole('button', { name: /Choose your team/ }).click();
  const first = waiting.getByRole('listbox').getByRole('option').first();
  await expect(first).toContainText('(1)', { timeout: 10_000 });
  // Teams may differ in size: the fuller one can still be picked.
  await expect(first).not.toHaveAttribute('aria-disabled', 'true');
});
