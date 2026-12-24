import { expect, test } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

// "Name that tune": the answer clock runs from the start of the clip and players can answer while it plays.
for (const knownLength of [true, false]) test(`a question answered from the start of the clip counts down and scores from the clip start (${knownLength ? 'clip length set' : 'length from the player'})`, async ({ context }) => {
  const question = {
    id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20,
    audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, ...(knownLength ? { audioDurationSec: 10 } : {}), answerFromClipStart: true,
  };
  await seedQuiz(context, [question], { title: 'Tune quiz' });
  await stubYouTube(context, { duration: 10, manual: true });
  const host = await openQuiz(context, 'Tune quiz');
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  // The answers are on the phone from the start, but locked until the clip really plays.
  await expect(phone.locator('.answer-option').first()).toBeVisible();
  const barPercent = () => phone.locator('.player-progress span').evaluate((bar: HTMLElement) => Number.parseFloat(bar.style.width));
  // Full while the clock has not started, as the Host's ring is.
  await expect.poll(barPercent).toBe(100);
  await youtube(host).start();
  // The countdown runs through the clip: 10 s clip + 20 s limit on the Host and on the phone.
  await expect(host.locator('.timer-orb span')).toHaveText(/^(29|30)$/);
  await expect(phone.getByRole('timer')).toHaveText(/^(29|30)s$/);
  await expect(host.locator('.timer-orb span')).toHaveText(/^(2[5-9])$/, { timeout: 8000 });
  // The phone's bar drains through the clip too, out of the same 30 s as the Host's ring (not full until 20 s are left).
  await expect.poll(barPercent).toBeLessThan(98);
  await expect(phone.locator('.answer-option').nth(1)).toBeEnabled();
  await phone.waitForTimeout(1000);
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-status')).toContainText('B · SENT');
  await phone.waitForTimeout(1000);
  await youtube(host).end();
  // The clock now counts down the time limit; the Host ends the question.
  await expect(host.locator('.timer-orb span')).toHaveText(/^(20|19)$/);
  await host.getByRole('button', { name: /End question/ }).first().click();
  const delta = host.locator('.stage-scores .round-delta').first();
  await expect(delta).toBeVisible();
  const points = Number((await delta.textContent())!.replace(/[^\d]/g, ''));
  // About a second into a 2 s clip plus 20 s: more than the 50% floor, less than the instant 1000 of the old behaviour.
  expect(points).toBeGreaterThan(900);
  expect(points).toBeLessThan(1000);
});
