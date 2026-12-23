import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function room(context: BrowserContext) {
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'pause-quiz', quiz: { title: 'Pause quiz', description: '', questions: [question('2 + 2?')] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Pause quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone: Page = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  return { host, phone };
}

test('the Host can pause a question: the clock stands, answers wait, and resuming keeps the time left', async ({ context }) => {
  const { host, phone } = await room(context);
  await host.bringToFront();
  await host.getByRole('button', { name: 'Pause' }).click();
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(phone.locator('.answer-status')).toContainText('PAUSED', { timeout: 10_000 });
  const frozen = await host.locator('.timer-orb > span').textContent();
  await host.waitForTimeout(2500);
  await expect(host.locator('.timer-orb > span')).toHaveText(frozen ?? '');
  // The phone's tiles are locked while paused.
  await expect(phone.locator('.answer-option').first()).toBeDisabled();

  await host.getByRole('button', { name: 'Resume' }).click();
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(phone.locator('.answer-status')).not.toContainText('PAUSED', { timeout: 10_000 });
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 1 / 1');
  const resumed = Number(await host.locator('.timer-orb > span').textContent());
  expect(resumed).toBeGreaterThanOrEqual(Number(frozen) - 2);

  // The P key does the same as the button.
  await host.keyboard.press('p');
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
  await host.keyboard.press('p');
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('a phone or tablet Host that leaves the app pauses the question; a computer goes on', async ({ context }) => {
  const { host, phone } = await room(context);
  const leave = (pointer: 'coarse' | 'fine') => host.evaluate((kind) => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => (query === '(pointer: coarse)' ? { ...real(query), matches: kind === 'coarse' } : real(query));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    window.matchMedia = real;
  }, pointer);

  await leave('fine');
  await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
  await leave('coarse');
  await expect(host.getByRole('button', { name: 'Resume' }).first()).toBeVisible();
  await expect(phone.locator('.answer-status')).toContainText('PAUSED');
});
