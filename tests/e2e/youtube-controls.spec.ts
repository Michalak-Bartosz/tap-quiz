import { expect, test } from '@playwright/test';

test('YouTube clip controls hide when the pointer is idle during playback and return on movement', async ({ context }) => {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Audio quiz', description: '', questions: [question] } }]));
    (window as unknown as { __ytVars?: unknown }).__ytVars = undefined;
    (window as unknown as { __ytSeeks: number[] }).__ytSeeks = [];
    (window as unknown as { YT: unknown }).YT = {
      PlayerState: { CUED: 5, ENDED: 0, PLAYING: 1 },
      Player: function StubPlayer(this: Record<string, unknown>, element: HTMLElement, options: { playerVars: unknown; events: { onReady: () => void; onStateChange: (event: { data: number }) => void } }) {
        this.destroy = () => undefined;
        this.getCurrentTime = () => 1;
        this.getDuration = () => 30;
        this.seekTo = (seconds: number) => { (window as unknown as { __ytSeeks: number[] }).__ytSeeks.push(seconds); };
        if (element.style.left === '-10000px') {
          this.cueVideoById = () => setTimeout(() => options.events.onStateChange({ data: 5 }), 0);
        } else {
          (window as unknown as { __ytVars: unknown }).__ytVars = options.playerVars;
          (window as unknown as { __ytEnd: () => void }).__ytEnd = () => options.events.onStateChange({ data: 0 });
          this.playVideo = () => options.events.onStateChange({ data: 1 });
          this.pauseVideo = () => options.events.onStateChange({ data: 2 });
        }
        setTimeout(() => options.events.onReady(), 0);
      },
    };
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Audio quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await page.bringToFront();
  const player = page.locator('.youtube-player');
  const controls = page.locator('.youtube-controls');
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(player).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __ytVars: { controls: number } }).__ytVars.controls)).toBe(0);
  await expect(controls).toHaveClass(/is-active/);
  // The clip starts by itself; the play button only comes back after a pause.
  await expect(controls).toHaveClass(/is-playing/);
  await expect(controls).toHaveClass(/is-active/);
  await expect(controls).not.toHaveClass(/is-active/, { timeout: 6000 });
  await expect(page.locator('.youtube-controls-bar')).toHaveCSS('opacity', '0');
  await player.hover({ position: { x: 20, y: 20 } });
  await player.hover({ position: { x: 40, y: 30 } });
  await expect(controls).toHaveClass(/is-active/);
  await controls.getByRole('button', { name: 'Pause clip', exact: true }).click();
  await expect(controls).toHaveClass(/is-active/);
  await page.waitForTimeout(3000);
  await expect(controls).toHaveClass(/is-active/);

  // The clip ends: a finished panel covers the embed and offers a replay that restarts from the clip start.
  await controls.getByRole('button', { name: 'Play clip', exact: true }).first().click();
  await page.evaluate(() => (window as unknown as { __ytEnd: () => void }).__ytEnd());
  await expect(controls).toHaveClass(/is-ended/);
  await expect(controls.locator('.youtube-controls-finished')).toHaveText('Clip finished');
  await expect(page.locator('.media-clip-status')).toHaveText('Clip finished');
  // A key or click right after the end is ignored on purpose (it would restart the clip by accident); a person waits a moment.
  await page.keyboard.press('r');
  await expect(controls).toHaveClass(/is-ended/);
  await page.waitForTimeout(900);
  await page.keyboard.press('r');
  await expect(controls).not.toHaveClass(/is-ended/);
  await expect(controls).toHaveClass(/is-playing/);
  expect(await page.evaluate(() => (window as unknown as { __ytSeeks: number[] }).__ytSeeks.at(-1))).toBe(0);
  // Space pauses and resumes the clip, and the replay button works with the pointer too.
  await page.keyboard.press('Space');
  await expect(controls).not.toHaveClass(/is-playing/);
  await page.keyboard.press('Space');
  await expect(controls).toHaveClass(/is-playing/);
  await page.evaluate(() => (window as unknown as { __ytEnd: () => void }).__ytEnd());
  await expect(controls).toHaveClass(/is-ended/);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Replay clip' }).last().click();
  await expect(controls).toHaveClass(/is-playing/);
  await expect(controls.getByRole('slider', { name: 'Clip progress' })).toBeVisible();
});
