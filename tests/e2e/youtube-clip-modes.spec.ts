import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';

type Mode = 'both' | 'audio' | 'video';
const MODES: Mode[] = ['both', 'audio', 'video'];

async function seed(context: BrowserContext, mode: Mode) {
  const question = {
    id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20,
    audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30,
    ...(mode === 'both' ? {} : { youtubeMode: mode }),
  };
  await seedQuiz(context, [question], { title: 'Mode quiz', rules: null });
  await stubYouTube(context);
}

async function expectMode(page: Page, mode: Mode) {
  const player = page.locator('.youtube-player');
  await expect(player).toHaveAttribute('data-clip-mode', mode);
  await expect(player.locator('.youtube-audio-cover')).toHaveCount(mode === 'audio' ? 1 : 0);
  // Picture-only clips are muted and offer no volume control; the other modes keep the sound controls.
  await expect(page.locator('.youtube-controls-volume')).toHaveCount(mode === 'video' ? 0 : 1);
  const mutes = (await youtube(page).read()).mutes;
  if (mode === 'video') expect(mutes).toBeGreaterThan(0);
  else expect(mutes).toBe(0);
  await expect(page.locator('.youtube-controls')).toHaveClass(/is-playing/);
}

/** Only a film takes the stage by itself: with the sound alone the answers stay on screen. */
async function expectCinema(stage: Locator, mode: Mode) {
  if (mode === 'audio') await expect(stage).not.toHaveClass(/is-cinema/);
  else await expect(stage).toHaveClass(/is-cinema/);
}

for (const mode of MODES) {
  test(`Practice plays a YouTube clip in ${mode} mode with cinema mode and shortcuts`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await seed(context, mode);
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Mode quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await expect(page.locator('.youtube-player')).toBeVisible();
    await expectMode(page, mode);
    await expectCinema(page.locator('.practice-play'), mode);
    await youtube(page).end();
    await expect(page.locator('.practice-play')).not.toHaveClass(/is-cinema/);
    await expect(page.locator('.youtube-controls')).toHaveClass(/is-ended/);
    await page.keyboard.press('f');
    await expect(page.locator('.practice-play')).toHaveClass(/is-cinema/);
    await context.close();
  });

  test(`Host plays a YouTube clip in ${mode} mode with cinema mode`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await seed(context, mode);
    const page = await openQuiz(context, 'Mode quiz');
    const link = await createRoom(page);
    await joinPhone(context, link, 'Ola');
    await page.bringToFront();
    await page.getByRole('button', { name: /Start game/ }).click();
    await expect(page.locator('.youtube-player')).toBeVisible();
    await expectMode(page, mode);
    await expectCinema(page.locator('.host-question-body'), mode);
    await youtube(page).end();
    await expect(page.locator('.answer-board')).toBeVisible();
    await expect(page.locator('.youtube-controls')).toHaveClass(/is-ended/);
    await context.close();
  });
}

test('The editor picks the clip mode, recognises YouTube Music and warns when embedding is not allowed', async ({ page }) => {
  await useEnglish(page);
  await page.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ status: 401, body: 'Unauthorized' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).first().click();
  await page.getByRole('button', { name: 'Add media' }).click();
  await page.getByRole('button', { name: 'YouTube', exact: true }).click();
  await page.getByLabel(/YouTube video ID or URL/).fill('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
  await expect(page.getByText('Recognised: YouTube Music')).toBeVisible();
  // A music link starts as sound only.
  await expect(page.getByRole('button', { name: 'Sound only' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/does not allow this video to be embedded/)).toBeVisible();
  await page.getByRole('button', { name: 'Picture only' }).click();
  await expect(page.getByRole('button', { name: 'Picture only' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.youtube-thumb')).toHaveCount(1);
});
