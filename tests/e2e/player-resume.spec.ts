import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function startRoom(context: BrowserContext, setup: (host: Page) => Promise<void> = async () => undefined) {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'resume-quiz',
      quiz: { title: 'Resume quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Resume quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await setup(host);
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

test('a Player reloading mid-question reconnects without tapping Resume and keeps their answer', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();

  await phone.reload();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
});

test('a reload with a saved session but no Host shows the error once and Leave clears the session', async ({ page }) => {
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
  await expect(page.getByRole('alert')).toContainText('No Host answered in this Room', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeEnabled();
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('an INVALID_TEAM answer after the Host accepts lets the Player pick another team and keep their spot', async ({ context }) => {
  const { host, link } = await startRoom(context, async (setupHost) => {
    await setupHost.locator('.mode-option').nth(1).click();
    await setupHost.locator('.room-advanced > summary').click();
    await setupHost.getByLabel('Approve each Player manually').check();
  });
  const join = async (name: string) => {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(0).click();
    await phone.getByRole('button', { name: /Join/ }).click();
    return phone;
  };
  const ola = await join('Ola');
  await expect(host.locator('.pending-join')).toHaveCount(1, { timeout: 10_000 });
  const kuba = await join('Kuba');
  await expect(host.locator('.pending-join')).toHaveCount(2, { timeout: 10_000 });

  await host.locator('.pending-join').filter({ hasText: 'Ola' }).getByRole('button', { name: 'Accept' }).click();
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.locator('.pending-join').filter({ hasText: 'Kuba' }).getByRole('button', { name: 'Accept' }).click();

  await expect(kuba.getByRole('alert')).toBeVisible({ timeout: 10_000 });
  await expect(kuba.locator('.join-page')).toBeVisible();
  await kuba.getByRole('button', { name: /Choose your team/ }).click();
  await kuba.getByRole('listbox').getByRole('option').nth(1).click();
  await kuba.getByRole('button', { name: /Join/ }).click();
  // The Host's earlier acceptance still counts: no second approval is needed.
  await expect(kuba.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
});
