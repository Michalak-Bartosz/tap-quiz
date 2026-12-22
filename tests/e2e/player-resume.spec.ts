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
  // No recent activity: the app opens the library and only offers the game back.
  await expect(page.locator('.library-page')).toBeVisible();
  await page.getByRole('button', { name: /Return to Room/ }).click();
  await expect(page.getByRole('alert')).toContainText('No Host answered in this Room', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeEnabled();
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
  await expect.poll(() => page.evaluate(() =>
    Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:')).length)).toBe(0);
});

test('an INVALID_TEAM answer after the Host accepts lets the Player pick another team and keep their spot', async ({ context }) => {
  const { host, link } = await startRoom(context, async (setupHost) => {
    await setupHost.locator('.radio-card').nth(1).click();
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

test('a reload mid-question keeps a sent text, slider and ordering answer', async ({ context }) => {
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'kinds-resume',
      quiz: { title: 'Kinds resume', description: '', questions: [
        { id: 't', text: 'Type the word', kind: 'TEXT', options: [], acceptedAnswers: ['word'], correctOptionIndex: 0, timeLimit: 60 },
        { id: 's', text: 'Slide it', kind: 'SLIDER', options: [], slider: { min: 0, max: 10, step: 1, correct: 5, tolerance: 0 }, correctOptionIndex: 0, timeLimit: 60 },
        { id: 'o', text: 'Order them', kind: 'ORDERING', options: ['One', 'Two', 'Three'], correctOptionIndex: 0, timeLimit: 60 },
      ] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Kinds resume' }).locator('.quiz-select').click();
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

  await phone.locator('.text-answer-input').fill('wrong');
  await phone.getByRole('button', { name: 'Send answer' }).click();
  await phone.reload();
  await expect(phone.locator('.text-answer-input')).toHaveValue('wrong', { timeout: 15_000 });
  await expect(phone.getByRole('button', { name: 'Answer sent' })).toBeDisabled();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Next question/ }).click();

  await phone.locator('.slider-input').fill('7');
  await phone.locator('.free-answer button').click();
  await phone.reload();
  await expect(phone.locator('.slider-value')).toHaveText('7', { timeout: 15_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Next question/ }).click();

  for (const name of ['Three', 'One', 'Two']) await phone.locator('.order-pool button', { hasText: name }).click();
  await phone.getByRole('button', { name: 'Send order' }).click();
  await phone.reload();
  await expect(phone.locator('.order-slot-item')).toHaveText(['Three', 'One', 'Two'], { timeout: 15_000 });
  await expect(phone.getByRole('button', { name: 'Order sent' })).toBeDisabled();
});

type MockNet = { __tapquizMockNet?: Array<{ drop: () => void; blackhole: () => void; restore: () => void }> };
const cutNetwork = (page: Page) => page.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.drop()));
const restoreNetwork = (page: Page) => page.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.restore()));

async function joinedPhone(context: BrowserContext, link: string, host: Page) {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('a network drop mid-question keeps the sent answer and the Player recovers on its own', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  await cutNetwork(phone);
  await expect(phone.getByText(/answers are locked/)).toBeVisible();
  await expect(phone.locator('.toast, .toast-viewport [role]').first()).toBeVisible({ timeout: 10_000 });
  await restoreNetwork(phone);
  // The screen and the selection stay through the outage, so only the lifted lock says the phone is back. The mock sends no
  // `online` event: the recovery waits for the slow retry (up to 12 s plus jitter).
  await expect(phone.getByText(/answers are locked/)).toHaveCount(0, { timeout: 20_000 });
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});

test('answers are locked while offline and work again after recovery', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await cutNetwork(phone);
  const tile = phone.locator('.answer-option').nth(1);
  await expect(tile).toBeDisabled();
  await expect(phone.locator('.answer-status')).toContainText('answers are locked');
  await restoreNetwork(phone);
  await expect(tile).toBeEnabled({ timeout: 20_000 });
  await tile.click();
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1);
  // No "not sent… reconnecting" warning is left over after the recovery.
  await expect(phone.getByText(/Answer not sent/)).toHaveCount(0);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
});

test('a Player offline when the question ends lands on the result after recovery', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await phone.locator('.answer-option').nth(1).click();
  await cutNetwork(phone);
  await host.getByRole('button', { name: /End question/ }).click();
  await phone.waitForTimeout(1000);
  await restoreNetwork(phone);
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByText('You got it')).toBeVisible();
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await expect(phone.locator('.answer-option.is-selected')).toHaveCount(0);
});

test('after a long outage the Player shows a retry action and recovers when the network returns', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await cutNetwork(phone);
  // The automatic retries are bounded; the Player is then told so and can retry by hand.
  const retry = phone.getByRole('button', { name: /Retry/i });
  await expect(retry.first()).toBeVisible({ timeout: 20_000 });
  await restoreNetwork(phone);
  await retry.first().click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 20_000 });
  await expect(retry).toHaveCount(0, { timeout: 20_000 });
  await expect(async () => {
    await phone.locator('.answer-option').nth(1).click();
    await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
});

test('a returning network (online event) reconnects a Player whose retries ran out', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await cutNetwork(phone);
  await expect(phone.getByRole('button', { name: /Retry/i }).first()).toBeVisible({ timeout: 20_000 });
  await restoreNetwork(phone);
  await phone.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(phone.getByRole('button', { name: /Retry/i })).toHaveCount(0, { timeout: 20_000 });
  await expect(async () => {
    await phone.locator('.answer-option').nth(1).click();
    await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
});

test('a silently dead connection is noticed within seconds and recovers when the Host is reachable again', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, link } = await startRoom(context);
  const phone = await joinedPhone(context, link, host);
  await phone.evaluate(() => (window as unknown as MockNet).__tapquizMockNet?.forEach((net) => net.blackhole()));
  // No close event is ever delivered; the Player must notice that the Host went quiet and say so.
  await expect(phone.getByRole('button', { name: /Retry/i }).first()).toBeVisible({ timeout: 40_000 });
  await restoreNetwork(phone);
  await phone.getByRole('button', { name: /Retry/i }).first().click();
  await expect(phone.getByRole('button', { name: /Retry/i })).toHaveCount(0, { timeout: 20_000 });
  await expect(async () => {
    await phone.locator('.answer-option').nth(1).click();
    await expect(phone.locator('.answer-option.is-selected')).toHaveCount(1, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 15_000 });
});

test('a Player who closed the tab comes back as the same Player, and leaving forgets them', async ({ context }) => {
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

  await phone.close();
  const reopened = await context.newPage();
  await reopened.setViewportSize({ width: 360, height: 640 });
  await reopened.goto(link);
  await expect(reopened.locator('.answering-page')).toBeVisible({ timeout: 15_000 });
  await expect(reopened.locator('.answer-option.is-selected')).toHaveCount(1);
});

test('the last nickname is the default for the next quiz, and can be changed', async ({ context }) => {
  const { link } = await startRoom(context);
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await phone.close();
  const next = await context.newPage();
  await next.goto(link.replace(/join=[^&#]+/, 'join=550e8400-e29b-41d4-a716-446655440000'));
  await expect(next.getByLabel('Your name')).toHaveValue('Ola');
  await next.getByLabel('Your name').fill('Ela');
  await expect(next.getByLabel('Your name')).toHaveValue('Ela');
});

test('a stale saved Player session opens the library with a quiet resume card, and Leave forgets it', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000', token: 'old-token', sessionKey: 'A'.repeat(43), nickname: 'Ada', pendingJoin: false,
    }));
  });
  await page.reload();
  await expect(page.locator('.library-page')).toBeVisible();
  await expect(page.locator('.player-resume-card')).toBeVisible();
  await page.locator('.player-resume-card').getByRole('button', { name: 'Leave' }).click();
  await expect(page.locator('.player-resume-card')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.library-page')).toBeVisible();
});

test('backing out of a half-made join does not bring the Join screen back after a reload', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000', token: '', sessionKey: 'A'.repeat(43), nickname: 'Ada', pendingJoin: true,
    }));
  });
  await page.reload();
  await expect(page.locator('.library-page')).toBeVisible();
  await expect(page.locator('.player-resume-card')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('a reloaded Host counts every Player of the question, also those not back yet', async ({ context }) => {
  const { host, link } = await startRoom(context);
  const join = async (name: string) => {
    const phone = await context.newPage();
    // The tabs share this browser's storage, so a phone's saved game would make the reloaded Host tab take itself for that
    // phone. These phones never save one: removing it afterwards races with WebKit delivering a closed tab's writes late.
    await phone.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (!key.startsWith('tapquiz_player_session_v2:')) setItem.call(this, key, value);
      };
    });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    return phone;
  };
  const ola = await join('Ola');
  const bob = await join('Bob');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 2');
  await ola.close();
  await bob.close();
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).first().click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 2', { timeout: 15_000 });
});
