import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function startRoom(context: BrowserContext, lock: boolean) {
  await context.addInitScript((enabled) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, lockAnswerAfterFirstChoice: enabled }));
    const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'lock-quiz',
      quiz: { title: 'Lock quiz', description: '', questions: [q('2 + 2?'), q('1 + 3?')] },
    }]));
  }, lock);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Lock quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

async function joinPlayer(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('with the lock on, the first answer stands and the phone says so', async ({ context }) => {
  const { host, link } = await startRoom(context, true);
  const ola = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await expect(ola.locator('.answer-status')).toContainText('Answer locked');
  await expect(ola.locator('.answer-status')).not.toContainText('TAP AGAIN TO CHANGE');
  await expect(ola.locator('.answer-option').nth(1)).toBeDisabled();
});

test('without the lock a Player can still change the answer', async ({ context }) => {
  const { host, link } = await startRoom(context, false);
  const ola = await joinPlayer(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 10_000 });
  await expect(ola.locator('.answer-option').nth(1)).toBeEnabled();
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.answer-option').nth(1)).toHaveAttribute('aria-pressed', 'true');
});
