import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/** Seconds of silence as a WAV data link, so the clip really plays and really ends. */
function silence(seconds: number): string {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds, 128);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return `data:audio/wav;base64,${Buffer.concat([head, data]).toString('base64')}`;
}

async function play(context: BrowserContext, question: Record<string, unknown>, names: string[]) {
  await context.addInitScript((extra) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const base = { text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer', ...(extra.kind ? {} : { parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }] }) };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'clock', quiz: { title: 'Clock quiz', description: '', questions: [{ id: 'q', ...base, ...extra }] } }]));
  }, question);
  const host = await context.newPage();
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Clock quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phones: Page[] = [];
  for (const name of names) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible();
    phones.push(phone);
  }
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.getByRole('button', { name: /Start game/ }).click();
  return { host, phones };
}

const seconds = async (host: Page) => Number(await host.locator('.timer-orb span').textContent());
const eyebrow = (host: Page) => host.locator('.stage-question .eyebrow');

test('the question clock stops for every answer, runs on after a wrong one, and time still runs out in the end', async ({ context }) => {
  test.setTimeout(90_000);
  const { host, phones: [ola, bartek, celina] } = await play(context, { timeLimit: 10, buzzer: { answerSec: 2 } }, ['Ola', 'Bartek', 'Celina']);

  await ola.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(eyebrow(host)).toHaveText('Question clock stopped');
  const first = await seconds(host);
  expect(first).toBeGreaterThan(5);
  // Ola's time runs out: a signal on both screens, but the floor stays with her until the Host decides.
  await expect(host.locator('.answer-clock')).toHaveText(/Time to answer is up/);
  await expect(ola.locator('.answer-clock')).toHaveText(/Time to answer is up/);
  // A Host reload does not start the clock again.
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  // Well past the deadline the question had when Ola buzzed in.
  await host.waitForTimeout(first * 1000);
  expect(await seconds(host)).toBe(first);
  await expect(bartek.locator('.player-clock')).toContainText(`${first}s`);

  await host.getByRole('button', { name: 'Wrong' }).click();
  await expect(eyebrow(host)).toHaveText(/^time left$/i);
  // Had the clock run during the wait, nothing would be left; a few seconds of slack cover a slow runner.
  expect(await seconds(host)).toBeGreaterThanOrEqual(first - 3);
  await expect.poll(() => seconds(host)).toBeLessThan(first);

  await expect(bartek.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready');
  await bartek.locator('.buzzer-button').click();
  await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
  // Bartek gets a full time to answer of his own, and the clock has stopped lower than before.
  await expect(host.locator('.answer-clock')).toContainText(/Time to answer: [12] s/);
  expect(await seconds(host)).toBeLessThan(first);
  await host.getByRole('button', { name: 'Wrong' }).click();

  // Celina never buzzes in: the time that was left runs out and nobody wins.
  await expect(celina.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready');
  await expect(host.locator('.buzzer-summary')).toBeVisible({ timeout: 15_000 });
  await expect(celina.locator('.result-page')).toBeVisible();
});

for (const afterWrong of ['restart', 'resume'] as const) {
  test(`a wrong answer after the clip has ended keeps the time that was left (${afterWrong})`, async ({ context }) => {
    test.setTimeout(60_000);
    const { host, phones: [ola, bartek] } = await play(context,
      { timeLimit: 15, audioSourceType: 'base64', audioUrl: silence(3), audioStartSec: 0, buzzer: { answerSec: 5, afterWrong } }, ['Ola', 'Bartek']);
    const paused = () => host.evaluate(() => document.querySelector<HTMLMediaElement>('audio, video')?.paused);
    await expect(eyebrow(host)).toHaveText(/^time left$/i);
    await expect.poll(() => seconds(host), { timeout: 15_000 }).toBeLessThan(13);
    await ola.locator('.buzzer-button').click();
    await expect(eyebrow(host)).toHaveText('Question clock stopped');
    const left = await seconds(host);
    await host.getByRole('button', { name: 'Wrong' }).click();
    if (afterWrong === 'restart') {
      // The clip plays again in front of a clock that still stands where it stopped.
      await expect.poll(paused).toBe(false);
      expect(await seconds(host)).toBe(left);
      await expect(eyebrow(host)).toHaveText(/^time left$/i, { timeout: 10_000 });
    } else {
      // The clip was over, so it stays silent and only the clock runs on.
      await host.waitForTimeout(500);
      expect(await paused()).toBe(true);
    }
    await expect.poll(() => seconds(host)).toBeLessThan(left);
    expect(await seconds(host)).toBeGreaterThanOrEqual(left - 3);
    await bartek.locator('.buzzer-button').click();
    await expect(host.locator('.buzzer-holder')).toContainText('Bartek has the floor');
    await host.getByRole('button', { name: 'Correct' }).click();
    await expect(host.locator('.buzzer-summary')).toContainText('Bartek took the round');
  });
}

test('a tile not picked in time is a wrong answer by itself, also with a reload of the Host in between', async ({ context }) => {
  test.setTimeout(60_000);
  const { host, phones: [ola, bartek] } = await play(context,
    { text: 'Fruit?', kind: 'CHOICE', options: ['Apple', 'Chair'], timeLimit: 15, buzzer: { answerSec: 4 } }, ['Ola', 'Bartek']);
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready');
  await ola.locator('.buzzer-button').click();
  await expect(ola.locator('.answer-clock')).toContainText('Time to answer');
  const left = await seconds(host);
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  // Everything waits for the Host: the question is paused and no time to answer runs.
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'paused');
  await expect(host.locator('.answer-clock')).toHaveCount(0);
  await host.getByRole('button', { name: 'Resume', exact: true }).click();
  // Ola has the floor again with a full time to answer, and loses it without anybody pressing anything.
  await expect(host.locator('.answer-clock')).toContainText(/Time to answer: [34] s/);
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'blocked', { timeout: 8000 });
  expect(await seconds(host)).toBeGreaterThanOrEqual(left - 2);
  await expect(bartek.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready');
  await bartek.locator('.buzzer-button').click();
  await bartek.locator('.answer-option').filter({ hasText: 'Apple' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Bartek took the round');
});

test('typed text that is not sent warns before the time to answer runs out, then counts as wrong', async ({ context }) => {
  const { host, phones: [ola] } = await play(context,
    { text: 'Fruit?', kind: 'TEXT', acceptedAnswers: ['Apple'], timeLimit: 15, buzzer: { answerSec: 5 } }, ['Ola', 'Bartek']);
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'ready');
  await ola.locator('.buzzer-button').click();
  await ola.locator('.text-answer-input').fill('App');
  await expect(ola.locator('.text-answer-warning')).toBeVisible();
  await expect(ola.locator('.buzzer-page')).toHaveAttribute('data-buzzer-state', 'blocked', { timeout: 8000 });
  await expect(host.locator('.buzzer-shut-out')).toContainText('Ola');
});
