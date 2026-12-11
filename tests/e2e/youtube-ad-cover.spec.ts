import { expect, test } from '@playwright/test';

// A sound-only YouTube clip hides the picture, but a pre-roll ad (the player never reaches PLAYING) must stay visible.
test('sound-only YouTube clip stays uncovered and clickable until it plays, and can be revealed by hand', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = {
      id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 30,
      audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30, youtubeMode: 'audio',
    };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Ad quiz', description: '', questions: [question] } }]));
    const w = window as unknown as { __ytPlaying: () => void; YT: unknown };
    w.YT = {
      PlayerState: { CUED: 5, ENDED: 0, PLAYING: 1 },
      Player: function StubPlayer(this: Record<string, unknown>, element: HTMLElement, options: { events: { onReady: () => void; onStateChange: (event: { data: number }) => void } }) {
        this.destroy = () => undefined;
        this.getCurrentTime = () => 1;
        this.getDuration = () => 30;
        this.seekTo = () => undefined;
        this.mute = () => undefined;
        this.isMuted = () => false;
        this.getVolume = () => 100;
        this.pauseVideo = () => undefined;
        if (element.style.left === '-10000px') {
          this.cueVideoById = () => setTimeout(() => options.events.onStateChange({ data: 5 }), 0);
        } else {
          w.__ytPlaying = () => options.events.onStateChange({ data: 1 });
          this.playVideo = () => undefined; // an ad is showing: no PLAYING yet
        }
        setTimeout(() => options.events.onReady(), 0);
      },
    };
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Ad quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  const cover = page.locator('.youtube-audio-cover');
  // No guessing at ads: while the clip has not played yet the embed is open and the Host is told it is loading.
  await expect(page.getByText('If YouTube shows an ad')).toBeVisible();
  await expect(cover).toHaveCount(0);
  await expect(page.locator('.youtube-player.is-open')).toHaveCount(1);
  // The clock stands still while the ad is in front of the clip.
  const clock = page.getByRole('timer');
  const frozen = await clock.textContent();
  await page.waitForTimeout(2500);
  await expect(clock).toHaveText(frozen!);
  await page.evaluate(() => (window as unknown as { __ytPlaying: () => void }).__ytPlaying());
  await expect(cover).toHaveCount(1);
  await expect(page.getByText('If YouTube shows an ad')).toHaveCount(0);
  // ...and runs again once the clip plays.
  await expect(clock).not.toHaveText(frozen!, { timeout: 5000 });
  // A video ad that reports PLAYING can be uncovered by hand, and covered again.
  await page.getByRole('button', { name: 'Ad showing? Reveal the player' }).click();
  await expect(cover).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the clip' }).click();
  await expect(cover).toHaveCount(1);
  await context.close();
});
