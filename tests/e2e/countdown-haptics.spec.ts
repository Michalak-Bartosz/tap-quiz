import { expect, test } from '@playwright/test';

// The countdown vibrates on the Player's phone like it ticks: a tap per second in the last five, a firmer one for
// the last two, a long buzz at zero; silent once the Player answered or when Haptics are off.
async function runQuestion(context: import('@playwright/test').BrowserContext, haptics: boolean, answerFirst: boolean) {
  // A run that answers gets a longer limit: under load the tap can land late, and it must still come before the last-five-seconds ticks.
  const timeLimit = answerFirst ? 14 : 6;
  await context.addInitScript(([hapticsEnabled, limit]) => {
    const w = window as unknown as { __buzz: Array<number | number[]> };
    w.__buzz = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern: number | number[]) => { w.__buzz.push(pattern); return true; } });
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled, soundEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'h', quiz: { title: 'Haptic quiz', description: '', questions: [
      { id: 'q', text: 'Quick one?', options: ['Yes', 'No', 'Maybe', 'Never'], correctOptionIndex: 0, timeLimit: limit }] } }]));
  }, [haptics, timeLimit] as const);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Haptic quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  // A second Player keeps the question open until time runs out.
  const other = await context.newPage();
  await other.setViewportSize({ width: 360, height: 640 });
  await other.goto(link);
  await other.getByLabel('Your name').fill('Kuba');
  await other.getByRole('button', { name: /Join/ }).click();
  await expect(other.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.evaluate(() => { (window as unknown as { __buzz: unknown[] }).__buzz.length = 0; });
  if (answerFirst) await phone.locator('.answer-option').first().click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 25_000 });
  return phone.evaluate(() => (window as unknown as { __buzz: Array<number | number[]> }).__buzz);
}

test('an unanswered countdown ticks on the phone and time up ends with the result buzz', async ({ context }) => {
  const buzz = await runQuestion(context, true, false);
  expect(buzz.filter((value) => value === 18 || value === 40).length).toBeGreaterThanOrEqual(3);
  // The result screen takes over at zero and gives its own miss buzz, so the countdown has no second long buzz.
  expect(buzz).toContain(120);
});

test('no countdown vibration once answered or with Haptics off', async ({ context, browser }) => {
  test.setTimeout(90_000); // two full questions in a row, the first one with a longer limit
  const answered = (await runQuestion(context, true, true)).filter((value) => value === 18 || value === 40 || Array.isArray(value) && value[0] === 160);
  expect(answered).toHaveLength(0);
  const off = await browser.newContext();
  const silent = (await runQuestion(off, false, false)).filter((value) => value === 18 || value === 40 || Array.isArray(value) && value[0] === 160);
  expect(silent).toHaveLength(0);
});
