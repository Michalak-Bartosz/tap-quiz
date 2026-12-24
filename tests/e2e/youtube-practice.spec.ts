import { expect, test } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { seedQuiz } from './helpers/room';

// Regression: a timed Practice question re-renders every second; the YouTube embed must survive that (it used to be rebuilt each second, so a clip never played).
test('Practice keeps one YouTube player across clock ticks and starts the clip by itself', async ({ page }) => {
  const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', audioStartSec: 10, audioEndSec: 22 };
  await seedQuiz(page.context(), [question], { title: 'Clip quiz', rules: null });
  await stubYouTube(page, { currentTime: 10, duration: 635 });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Clip quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.youtube-player')).toBeVisible();
  await page.waitForTimeout(2600);
  const state = await youtube(page).read();
  expect(state.created).toBe(1);
  expect(state.starts).toBe(1);
  await expect(page.locator('.youtube-controls')).toHaveClass(/is-playing/);
});

// In cinema mode only the switch back to the answers sits in the corner; "End practice" must not overlap it.
for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
  test(`Practice cinema mode hides the exit button so it cannot collide with the cinema switch (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
  const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', audioStartSec: 10, audioEndSec: 22 };
  await seedQuiz(page.context(), [question], { title: 'Clip quiz', rules: null });
    await stubYouTube(page, { currentTime: 10, duration: 635 });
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
  const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'zzzzzzzzzzz', audioStartSec: 0, audioDurationSec: 10 };
  await seedQuiz(page.context(), [question], { title: 'Broken clip quiz', rules: null });
  await stubYouTube(page, { broken: true });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Broken clip quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.getByText('The YouTube video could not be loaded.')).toBeVisible();
  await expect(page.locator('.youtube-controls')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enable sound' })).toHaveCount(0);
  await page.getByRole('button', { name: /^B/ }).first().click();
});

test('A YouTube clip that failed to load can be loaded again', async ({ page }) => {
  const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 60, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
  await seedQuiz(page.context(), [question], { title: 'Flaky clip quiz', rules: null });
  await stubYouTube(page, { broken: 'once' });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Flaky clip quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('The YouTube video could not be loaded.')).toHaveCount(0);
  await expect(page.locator('.youtube-controls')).toHaveClass(/is-playing/);
});
