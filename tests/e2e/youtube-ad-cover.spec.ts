import { expect, test, type Browser } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';

async function practise(browser: Browser, youtubeMode: 'audio' | 'both') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript((mode) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = {
      id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 30,
      audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30, youtubeMode: mode,
    };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Ad quiz', description: '', questions: [question] } }]));
  }, youtubeMode);
  await stubYouTube(context, { manual: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Ad quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  return { context, page };
}

// Nothing of YouTube's may show while a clip loads, but an ad or a blocked autoplay needs the bare embed.
test('a YouTube clip stays covered while it loads, and a clip that does not start gets the bare player', async ({ browser }) => {
  const { context, page } = await practise(browser, 'audio');
  const cover = page.locator('.youtube-audio-cover');
  await expect(cover).toHaveCount(1);
  await expect(page.getByText('Loading the clip…', { exact: true })).toBeVisible();
  await expect(page.locator('.youtube-player.is-open')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enable sound' })).toHaveCount(0);
  // No guessing at ads: after a while the embed is open and the Host is told it is loading.
  await expect(page.getByText('Skip any ad in the player')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enable sound' })).toBeVisible();
  await expect(cover).toHaveCount(0);
  await expect(page.locator('.youtube-player.is-open')).toHaveCount(1);
  // The clock stands still while the ad is in front of the clip.
  const clock = page.getByRole('timer');
  const frozen = await clock.textContent();
  await page.waitForTimeout(2500);
  await expect(clock).toHaveText(frozen!);
  await youtube(page).start();
  await expect(cover).toHaveCount(1);
  await expect(page.getByText('Skip any ad in the player')).toHaveCount(0);
  // ...and runs again once the clip plays.
  await expect(clock).not.toHaveText(frozen!, { timeout: 5000 });
  // A video ad that reports PLAYING can be uncovered by hand, and covered again.
  await page.getByRole('button', { name: 'Ad showing? Reveal the player' }).click();
  await expect(cover).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the clip' }).click();
  await expect(cover).toHaveCount(1);
  await context.close();
});

test('the places YouTube draws on stay masked after a start and after buffering, and then clear', async ({ browser }) => {
  const { context, page } = await practise(browser, 'both');
  const cover = page.locator('.youtube-cover');
  const masks = page.locator('.youtube-masks');
  await expect(cover).toHaveClass(/is-on/);
  await youtube(page).start();
  await expect(cover).not.toHaveClass(/is-on/);
  await expect(masks).toHaveClass(/is-on/);
  await expect(masks).not.toHaveClass(/is-on/, { timeout: 8000 });
  // A stall is not a pause: no play button over the picture, only the masks come back.
  await youtube(page).buffer();
  await expect(masks).toHaveClass(/is-on/);
  await expect(page.locator('.youtube-controls-big')).toHaveCount(0);
  await youtube(page).start();
  await expect(masks).not.toHaveClass(/is-on/, { timeout: 8000 });
  await context.close();
});
