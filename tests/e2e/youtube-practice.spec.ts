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

// In cinema mode only the switch back to the answers sits in the corner; "End practice" must not overlap it.
for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
  test(`Practice cinema mode hides the exit button so it cannot collide with the cinema switch (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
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
    await expect(page.locator('.practice-play')).toHaveClass(/is-cinema/);
    await expect(page.locator('.cinema-toggle')).toBeVisible();
    await expect(page.locator('.practice-quit')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('.practice-play')).not.toHaveClass(/is-cinema/);
    await expect(page.locator('.practice-quit')).toBeVisible();
  });
}

test('A YouTube link that cannot load shows a plain message, no dead player controls, and the answers stay reachable', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'zzzzzzzzzzz', audioStartSec: 0, audioDurationSec: 10 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Broken clip quiz', description: '', questions: [question] } }]));
    (window as unknown as { YT: unknown }).YT = {
      PlayerState: { CUED: 5, ENDED: 0, PLAYING: 1 },
      Player: function StubPlayer(this: Record<string, unknown>, _element: HTMLElement, options: { events: { onReady: () => void; onError: () => void } }) {
        this.destroy = () => undefined;
        this.seekTo = () => undefined;
        setTimeout(() => { options.events.onReady(); options.events.onError(); }, 0);
      },
    };
  });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Broken clip quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText('The YouTube video could not be loaded.')).toBeVisible();
  await expect(page.locator('.youtube-controls')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enable sound' })).toHaveCount(0);
  await page.getByRole('button', { name: /^B/ }).first().click();
});
