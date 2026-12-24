import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz } from './helpers/room';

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
  const host = await openQuiz(context, 'Haptic quiz');
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'Ola');
  // A second Player keeps the question open until time runs out.
  await joinPhone(context, link, 'Kuba');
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

test('a text answer to one question does not silence the countdown of the next', async ({ context }) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __buzz: Array<number | number[]> };
    w.__buzz = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern: number | number[]) => { w.__buzz.push(pattern); return true; } });
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: true, soundEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'h', quiz: { title: 'Haptic quiz', description: '', questions: [
      { id: 't', text: 'Name a colour?', kind: 'TEXT', options: [], acceptedAnswers: ['red'], correctOptionIndex: 0, timeLimit: 60 },
      { id: 'q', text: 'Quick one?', options: ['Yes', 'No', 'Maybe', 'Never'], correctOptionIndex: 0, timeLimit: 7 }] } }]));
  });
  const host = await openQuiz(context, 'Haptic quiz');
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.getByRole('textbox', { name: 'Your answer' }).fill('red');
  await phone.getByRole('button', { name: 'Send answer' }).click();
  await expect(host.locator('.stage-progress')).toHaveText(/1 (of|\/) ?2/);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phone.locator('.answering-page .answer-board')).toBeVisible({ timeout: 10_000 });
  await phone.evaluate(() => { (window as unknown as { __buzz: unknown[] }).__buzz.length = 0; });
  await expect(phone.locator('.result-page')).toBeVisible({ timeout: 25_000 });
  const buzz = await phone.evaluate(() => (window as unknown as { __buzz: Array<number | number[]> }).__buzz);
  expect(buzz.filter((value) => value === 18 || value === 40).length).toBeGreaterThanOrEqual(3);
});
