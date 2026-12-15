import { expect, test } from '@playwright/test';

// "Name that tune": the answer clock runs from the start of the clip and players can answer while it plays.
for (const knownLength of [true, false]) test(`a question answered from the start of the clip counts down and scores from the clip start (${knownLength ? 'clip length set' : 'length from the player'})`, async ({ context }) => {
  await context.addInitScript((withLength) => {
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = {
      id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20,
      audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, ...(withLength ? { audioDurationSec: 10 } : {}), answerFromClipStart: true,
    };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'tune', quiz: { title: 'Tune quiz', description: '', questions: [question] } }]));
    const w = window as unknown as { __clip: { start: () => void; end: () => void }; YT: unknown };
    w.__clip = { start: () => undefined, end: () => undefined };
    w.YT = {
      PlayerState: { CUED: 5, ENDED: 0, PLAYING: 1 },
      Player: function StubPlayer(this: Record<string, unknown>, element: HTMLElement, options: { events: { onReady: () => void; onStateChange: (event: { data: number }) => void } }) {
        this.destroy = () => undefined;
        this.getCurrentTime = () => 1;
        this.getDuration = () => 10;
        this.seekTo = () => undefined;
        this.mute = () => undefined;
        this.isMuted = () => false;
        this.getVolume = () => 100;
        this.pauseVideo = () => undefined;
        this.playVideo = () => undefined;
        if (element.style.left === '-10000px') {
          this.cueVideoById = () => setTimeout(() => options.events.onStateChange({ data: 5 }), 0);
        } else {
          w.__clip = { start: () => options.events.onStateChange({ data: 1 }), end: () => options.events.onStateChange({ data: 0 }) };
        }
        setTimeout(() => options.events.onReady(), 0);
      },
    };
  }, knownLength);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Tune quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  // The answers are on the phone from the start, but locked until the clip really plays.
  await expect(phone.locator('.answer-option').first()).toBeVisible();
  await host.evaluate(() => (window as unknown as { __clip: { start: () => void } }).__clip.start());
  // The countdown runs through the clip: 10 s clip + 20 s limit on the Host and on the phone.
  await expect(host.locator('.timer-orb span')).toHaveText(/^(29|30)$/);
  await expect(phone.getByRole('timer')).toHaveText(/^(29|30)s$/);
  await expect(host.locator('.timer-orb span')).toHaveText(/^(2[5-9])$/, { timeout: 8000 });
  await expect(phone.locator('.answer-option').nth(1)).toBeEnabled();
  await phone.waitForTimeout(1000);
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-status')).toContainText('B · SENT');
  await phone.waitForTimeout(1000);
  await host.evaluate(() => (window as unknown as { __clip: { end: () => void } }).__clip.end());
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
