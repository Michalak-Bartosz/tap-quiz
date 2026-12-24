import { expect, test } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

test('YouTube clip controls hide when the pointer is idle during playback and return on movement', async ({ context }) => {
  const question = { id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
  await seedQuiz(context, [question], { title: 'Audio quiz', rules: null });
  await stubYouTube(context);
  const page = await openQuiz(context, 'Audio quiz');
  const link = await createRoom(page);
  await joinPhone(context, link, 'Ola');
  await page.bringToFront();
  const player = page.locator('.youtube-player');
  const controls = page.locator('.youtube-controls');
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(player).toBeVisible();
  expect((await youtube(page).read()).vars?.controls).toBe(0);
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
  await youtube(page).end();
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
  expect((await youtube(page).read()).seeks.at(-1)).toBe(0);
  // Space pauses and resumes the clip, and the replay button works with the pointer too.
  await page.keyboard.press('Space');
  await expect(controls).not.toHaveClass(/is-playing/);
  await page.keyboard.press('Space');
  await expect(controls).toHaveClass(/is-playing/);
  await youtube(page).end();
  await expect(controls).toHaveClass(/is-ended/);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Replay clip' }).last().click();
  await expect(controls).toHaveClass(/is-playing/);
  await expect(controls.getByRole('slider', { name: 'Clip progress' })).toBeVisible();
});
