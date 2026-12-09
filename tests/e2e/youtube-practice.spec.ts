import { expect, test } from '@playwright/test';

// Regression: a timed Practice question re-renders every second; the YouTube embed must survive that (it used to be rebuilt each second, so a clip never played).
test('Practice keeps one YouTube player across clock ticks and starts the clip by itself', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', audioStartSec: 10, audioEndSec: 22 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Clip quiz', description: '', questions: [question] } }]));
    const w = window as unknown as { __ytCreated: number; __ytPlays: number; YT: unknown };
    w.__ytCreated = 0;
    w.__ytPlays = 0;
    w.YT = {
      PlayerState: { CUED: 5, ENDED: 0, PLAYING: 1 },
      Player: function StubPlayer(this: Record<string, unknown>, _element: HTMLElement, options: { events: { onReady: () => void; onStateChange: (event: { data: number }) => void } }) {
        w.__ytCreated += 1;
        this.destroy = () => undefined;
        this.getCurrentTime = () => 10;
        this.getDuration = () => 635;
        this.seekTo = () => undefined;
        this.pauseVideo = () => options.events.onStateChange({ data: 2 });
        this.playVideo = () => { w.__ytPlays += 1; options.events.onStateChange({ data: 1 }); };
        setTimeout(() => options.events.onReady(), 0);
      },
    };
  });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Clip quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.youtube-player')).toBeVisible();
  await page.waitForTimeout(2600);
  const state = await page.evaluate(() => { const w = window as unknown as { __ytCreated: number; __ytPlays: number }; return { created: w.__ytCreated, plays: w.__ytPlays }; });
  expect(state.created).toBe(1);
  expect(state.plays).toBe(1);
  await expect(page.locator('.youtube-controls')).toHaveClass(/is-playing/);
});
