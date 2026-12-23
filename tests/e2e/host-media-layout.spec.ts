import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { animationsDone } from './helpers/settle';

async function startYoutubeQuestion(context: import('@playwright/test').BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'a', text: 'Which song is this, and who sings it in the video?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'yt', quiz: { title: 'Cinema quiz', description: '', questions: [question] } }]));
  });
  await stubYouTube(context);
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Cinema quiz' }).locator('.quiz-select').click();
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
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(page.locator('.youtube-player')).toBeVisible();
  return page;
}

/** Where an element rests: entrance animations are waited out first. */
const box = async (page: Page, selector: string) => {
  await expect(page.locator(selector).first()).toBeVisible();
  await animationsDone(page);
  return (await page.locator(selector).first().boundingBox())!;
};

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 3840, height: 2160 }]) {
  test(`a clip starts in cinema mode, then settles into two columns and can return (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await startYoutubeQuestion(context);
    // Cinema mode while the clip is pending/playing: the player dominates and the answers wait.
    await expect(page.locator('.host-question-body')).toHaveClass(/is-cinema/);
    await expect(page.locator('.answer-board')).toBeHidden();
    const cinema = await box(page, '.youtube-player');
    expect(cinema.height).toBeGreaterThanOrEqual(viewport.height * 0.4);
    expect(cinema.width).toBeGreaterThanOrEqual(viewport.width * 0.4);
    // The clip ends: answers appear, the media moves to the left column and stays big.
    await youtube(page).end();
    await expect(page.locator('.answer-board')).toBeVisible();
    await expect(page.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
    const media = await box(page, '.youtube-player');
    const tiles = await box(page, '.answer-board');
    expect(media.x + media.width).toBeLessThanOrEqual(tiles.x + 1);
    expect(media.width).toBeGreaterThanOrEqual(viewport.width * 0.4);
    expect(media.height).toBeGreaterThanOrEqual(viewport.height * 0.3);
    const lastTile = await box(page, '.answer-option:last-child');
    const footer = await box(page, '.stage-footer');
    expect(lastTile.y + lastTile.height).toBeLessThanOrEqual(viewport.height);
    expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(page.locator('.stage-question h2')).toBeInViewport();
    await expect(page.locator('.timer-orb')).toBeInViewport();
    // Nothing restarts the clip by itself: the answers stay up and the player stays finished.
    await page.waitForTimeout(2500);
    await expect(page.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
    await expect(page.locator('.youtube-controls')).toHaveClass(/is-ended/);
    await expect(page.locator('.answer-board')).toBeVisible();
    // The button and the F key switch back to cinema mode and again to the answers.
    await page.getByRole('button', { name: /Cinema mode/ }).click();
    await expect(page.locator('.host-question-body')).toHaveClass(/is-cinema/);
    await page.keyboard.press('f');
    await expect(page.locator('.answer-board')).toBeVisible();
    // Replaying the clip returns to the big picture.
    await page.waitForTimeout(900);
    await page.keyboard.press('r');
    await expect(page.locator('.host-question-body')).toHaveClass(/is-cinema/);
    // The replay runs out: the answers come back by themselves.
    await youtube(page).start();
    await youtube(page).end();
    await expect(page.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
    await expect(page.locator('.answer-board')).toBeVisible();
    await context.close();
  });
}

// Skip audio and the player's own buttons must stay clear of the player bar, whatever the shape of the screen.
for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 2560, height: 1080 }, { width: 3840, height: 2160 }, { width: 800, height: 1100 }]) {
  test(`cinema buttons never cover the player controls (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await startYoutubeQuestion(context);
    const media = page.locator('.host-question-body.is-cinema > .host-question-media');
    await expect(media.getByRole('button', { name: 'Skip audio' })).toBeVisible();
    const controls = ['.youtube-controls-bar', '.cinema-toggle'];
    const buttons = await media.locator('button.button:visible:not(.cinema-toggle)').all();
    const taken = await Promise.all(controls.map((selector) => box(page, selector)));
    for (const button of buttons) {
      const area = (await button.boundingBox())!;
      for (const other of taken) {
        const apart = area.x + area.width <= other.x || other.x + other.width <= area.x || area.y + area.height <= other.y || other.y + other.height <= area.y;
        expect(apart, `${await button.textContent()} at ${JSON.stringify(area)} overlaps ${JSON.stringify(other)}`).toBe(true);
      }
      taken.push(area);
    }
    await page.screenshot({ path: `test-results/cinema-${viewport.width}x${viewport.height}.png` });
    await context.close();
  });
}

// A plain video file (not YouTube) must follow the same flow: cinema while it plays, two columns once it ends.
test('a video file clip starts in cinema mode and settles into two columns when it ends', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const video = readFileSync(new URL('./assets/red-clip.webm', import.meta.url));
  await context.route('**/tapquiz-test-clip.webm', (route) => route.fulfill({ body: video, contentType: 'video/webm' }));
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'dark', hapticsEnabled: false }));
    const question = { id: 'v', text: 'What colour is the screen?', options: ['Red', 'Blue', 'Yellow', 'Green'], correctOptionIndex: 0, timeLimit: 20, audioSourceType: 'url', audioUrl: `${location.origin}/tapquiz-test-clip.webm`, audioStartSec: 0, audioEndSec: 2 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'v', quiz: { title: 'Video quiz', description: '', questions: [question] } }]));
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Video quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await page.bringToFront();
  await page.getByRole('button', { name: /Start game/ }).click();
  const body = page.locator('.host-question-body');
  await expect(page.locator('.host-media-player video')).toBeVisible();
  await expect(body).toHaveClass(/is-cinema/);
  await expect(page.locator('.answer-board')).toBeHidden();
  const cinema = (await page.locator('.host-media-player video').boundingBox())!;
  expect(cinema.height).toBeGreaterThanOrEqual(1080 * 0.4);
  const sound = page.getByRole('button', { name: 'Enable sound' });
  if (await sound.isVisible()) await sound.click();
  await expect(page.locator('.answer-board')).toBeVisible({ timeout: 15_000 });
  await expect(body).not.toHaveClass(/is-cinema/);
  const media = (await page.locator('.host-media-player video').boundingBox())!;
  const tiles = (await page.locator('.answer-board').boundingBox())!;
  expect(media.x + media.width).toBeLessThanOrEqual(tiles.x + 1);
  await page.keyboard.press('f');
  await expect(body).toHaveClass(/is-cinema/);
  await page.keyboard.press('f');
  await expect(body).not.toHaveClass(/is-cinema/);
  // A replay goes big again and gives the answers back when it runs out.
  await page.waitForTimeout(900);
  await page.keyboard.press('r');
  await expect(body).toHaveClass(/is-cinema/);
  await expect(body).not.toHaveClass(/is-cinema/, { timeout: 15_000 });
  await context.close();
});

test('Practice has the same cinema mode for a video clip', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const video = readFileSync(new URL('./assets/red-clip.webm', import.meta.url));
  await context.route('**/tapquiz-test-clip.webm', (route) => route.fulfill({ body: video, contentType: 'video/webm' }));
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'v', text: 'What colour is the screen?', options: ['Red', 'Blue', 'Yellow', 'Green'], correctOptionIndex: 0, timeLimit: 60, audioSourceType: 'url', audioUrl: `${location.origin}/tapquiz-test-clip.webm`, audioStartSec: 0, audioEndSec: 2 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'v', quiz: { title: 'Video quiz', description: '', questions: [question] } }]));
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Video quiz' }).getByRole('button', { name: /Practice/ }).first().click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  const play = page.locator('.practice-play');
  await expect(page.locator('.practice-media video')).toBeVisible();
  // The clip starts (autoplay, or the Enable sound button where the browser blocks it) and goes big.
  const sound = page.getByRole('button', { name: 'Enable sound' });
  if (await sound.isVisible()) await sound.click();
  await expect(play).toHaveClass(/is-cinema/);
  await expect(page.locator('.answer-board')).toBeHidden();
  expect((await page.locator('.practice-media video').boundingBox())!.height).toBeGreaterThanOrEqual(800 * 0.4);
  await expect(page.locator('.answer-board')).toBeVisible({ timeout: 15_000 });
  await expect(play).not.toHaveClass(/is-cinema/);
  await page.keyboard.press('f');
  await expect(play).toHaveClass(/is-cinema/);
  await page.getByRole('button', { name: /Show answers/ }).click();
  await expect(page.locator('.answer-board')).toBeVisible();
  // A replay goes big again and gives the answers back when it runs out.
  await page.waitForTimeout(900);
  await page.keyboard.press('r');
  await expect(play).toHaveClass(/is-cinema/);
  await expect(play).not.toHaveClass(/is-cinema/, { timeout: 15_000 });
  await context.close();
});

// An auction must give nothing away: a video file waits silent and blacked out until the bids are in.
test('a video file stays stopped and hidden while the auction is open', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const video = readFileSync(new URL('./assets/red-clip.webm', import.meta.url));
  await context.route('**/tapquiz-test-clip.webm', (route) => route.fulfill({ body: video, contentType: 'video/webm' }));
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = { id: 'v', text: 'What colour is the screen?', options: ['Red', 'Blue'], correctOptionIndex: 0, timeLimit: 20, audioSourceType: 'url', audioUrl: `${location.origin}/tapquiz-test-clip.webm`, audioStartSec: 0, audioEndSec: 2, delivery: 'buzzer', buzzer: { bid: true } };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'v', quiz: { title: 'Video auction', description: '', questions: [question] } }]));
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('.quiz-card').filter({ has: page.locator('strong', { hasText: /^Video auction$/ }) }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();
  const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await page.bringToFront();
  await page.getByRole('button', { name: /Start game/ }).click();
  const clip = page.locator('.host-media-player video');
  await expect(clip).toHaveClass(/is-held/);
  await page.keyboard.press('Space');
  await page.keyboard.press('r');
  await page.keyboard.press('ArrowRight');
  expect(await clip.evaluate((element: HTMLVideoElement) => ({ paused: element.paused, time: element.currentTime }))).toEqual({ paused: true, time: 0 });
  await expect(page.locator('.media-clip-actions button')).toHaveCount(0);
  // Nobody bids: the auction closes by itself and the clip is shown and played.
  await expect(clip).not.toHaveClass(/is-held/, { timeout: 15_000 });
  await context.close();
});
