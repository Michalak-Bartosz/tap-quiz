import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function room(context: BrowserContext, options: object, phoneClockSkewMs = 0) {
  await context.addInitScript((rules) => {
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ getReady: true, ...rules }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'ready-quiz', quiz: { title: 'Ready quiz', description: '', questions: [question('2 + 2?'), question('3 + 3?')] } }]));
  }, options);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Ready quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone: Page = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  if (phoneClockSkewMs) {
    await phone.addInitScript((skew) => {
      const real = Date.now.bind(Date);
      const clock = window as unknown as { __skew: number };
      clock.__skew = skew;
      Date.now = () => real() + clock.__skew;
    }, phoneClockSkewMs);
  }
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.bringToFront();
  return { host, phone };
}

test('a 3-2-1 runs on the Host and the phone before the question opens, and answers wait for it', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.get-ready')).toBeVisible();
  await expect(host.locator('.get-ready-count')).toHaveText(/^[123]$/);
  await expect(phone.locator('.get-ready')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?', { timeout: 10_000 });
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-status')).toContainText('sent', { ignoreCase: true });
});

test('with the countdown switched off the question opens at once', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?');
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.get-ready')).toHaveCount(0);
});

test('a phone whose clock runs ahead never gets stuck on "Get ready" when the countdown is off', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false }, 250);
  // The phone measured the Host's clock while it ran ahead; now its own clock drifts back, so its idea of the Host's time lags a little.
  await phone.evaluate(() => { (window as unknown as { __skew: number }).__skew = 100; });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answer-option').first()).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
});
