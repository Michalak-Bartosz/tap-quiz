import { expect, test, type Page } from '@playwright/test';
import { animationsDone } from './helpers/settle';
import { stubYouTube, youtube } from './helpers/youtube';
import { png, wav } from './helpers/media';
import { seedQuiz } from './helpers/room';

// Regression: the answer tiles moved (by up to 200px) while a clip loaded or failed, so a Player could tap another answer than the one aimed at.
const SIZES = [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1280, height: 720 }, { width: 1280, height: 1000 }];
const PICTURE = 'https://pictures.example/wide.svg';

async function openPractice(page: Page, media: Record<string, unknown>) {
  const question = { id: 'a', text: 'Which film?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 60, ...media };
  await seedQuiz(page.context(), [question], { title: 'Slot quiz', rules: null });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Slot quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
}

/**
 * Where the first answer rests on the page (not the window, so a scroll does not count as a move): read until it stops
 * changing, so an entrance still under way (slower when the machine is busy) is not taken for the layout.
 */
async function answerTop(page: Page): Promise<number> {
  const read = async () => {
    await animationsDone(page);
    return page.locator('.answer-option').first().evaluate((node) => Math.round(node.getBoundingClientRect().top + window.scrollY));
  };
  let last = await read();
  await expect.poll(async () => { const previous = last; last = await read(); return last - previous; }, { intervals: [250] }).toBe(0);
  return last;
}

const CLIP = { audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', audioStartSec: 0, audioDurationSec: 10 };

for (const size of SIZES) {
  test(`Practice answers stay put while a YouTube clip loads, plays, ends or fails (${size.width}x${size.height})`, async ({ browser, baseURL }) => {
    const tops: Record<string, number> = {};
    const run = async (options: Parameters<typeof stubYouTube>[1], steps: (page: Page) => Promise<void>) => {
      // Entrance animations slide the tiles in; without them a measurement is the settled layout.
      const context = await browser.newContext({ baseURL, viewport: size, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await stubYouTube(page, options);
      await openPractice(page, CLIP);
      await steps(page);
      await context.close();
    };
    await run({ neverReady: true }, async (page) => {
      await expect(page.locator('.youtube-player')).toBeVisible();
      tops.notReady = await answerTop(page);
    });
    await run({ manual: true }, async (page) => {
      await expect(page.getByRole('button', { name: 'Enable sound' })).toBeVisible();
      tops.loading = await answerTop(page);
      await youtube(page).start();
      await expect(page.locator('.practice-play')).toHaveClass(/is-cinema/);
      await page.keyboard.press('Escape');
      await expect(page.locator('.youtube-reveal-toggle')).toBeVisible();
      tops.playing = await answerTop(page);
      await youtube(page).end();
      await expect(page.locator('.media-clip-status')).toHaveText('Clip finished');
      tops.finished = await answerTop(page);
    });
    await run({ broken: true }, async (page) => {
      await expect(page.getByText('The YouTube video could not be loaded.')).toBeVisible();
      tops.failed = await answerTop(page);
    });
    expect(tops).toEqual({ notReady: tops.notReady, loading: tops.notReady, playing: tops.notReady, finished: tops.notReady, failed: tops.notReady });
  });

  test(`Practice answers stay put while a picture arrives (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(PICTURE, async (route) => {
      await held;
      await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="teal"/></svg>' });
    });
    await openPractice(page, { imageUrl: PICTURE, imageAlt: 'Teal' });
    await expect(page.locator('.answer-option').first()).toBeVisible();
    const before = await answerTop(page);
    // Every frame counts: a jump of a single frame is enough for a press to land on nothing.
    await page.evaluate(() => {
      const state = window as unknown as { tops: number[] };
      state.tops = [];
      const read = () => {
        state.tops.push(Math.round(document.querySelector('.answer-option')!.getBoundingClientRect().top + window.scrollY));
        requestAnimationFrame(read);
      };
      read();
    });
    release();
    await expect(page.locator('.image-stage.is-fitted')).toBeVisible();
    await expect.poll(async () => Math.abs(await answerTop(page) - before)).toBeLessThanOrEqual(2);
    const tops = await page.evaluate(() => (window as unknown as { tops: number[] }).tops);
    expect(Math.max(...tops.map((top) => Math.abs(top - before)))).toBeLessThanOrEqual(2);
  });
}

// The picture and the sound of one question shared the little height a phone leaves them: the picture shrank to a
// thumbnail, or to nothing above an uploaded sound, and the sound strip to a few millimetres.
const SILENCE = `data:audio/wav;base64,${wav(20).toString('base64')}`;
const PICTURE_AND_SOUND = {
  'a YouTube sound': { ...CLIP, youtubeMode: 'audio' },
  'an uploaded sound': { audioSourceType: 'base64', audioUrl: SILENCE, audioDurationSec: 20 },
};
for (const [name, sound] of Object.entries(PICTURE_AND_SOUND)) test(`Practice shows the picture of a question with ${name} on a phone`, async ({ page, context }) => {
  await stubYouTube(context, { currentTime: 1 });
  await page.setViewportSize({ width: 360, height: 640 });
  await openPractice(page, { ...sound, imageUrl: png(600, 400) });
  for (const [width, height] of [[360, 640], [390, 844], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await page.locator('.practice-play .image-stage').boundingBox())!.height, { message: `picture ${width}x${height}` }).toBeGreaterThanOrEqual(110);
    if (!('youtubeMode' in sound)) continue;
    const strip = page.locator('.practice-play .youtube-player');
    await expect.poll(async () => (await strip.boundingBox())!.height, { message: `strip ${width}x${height}` }).toBeGreaterThanOrEqual(95);
    await expect.poll(() => strip.evaluate((player) => {
      const box = player.getBoundingClientRect();
      const controls = player.querySelector('.youtube-controls-button')!.getBoundingClientRect().top;
      return [...player.querySelectorAll('.youtube-cover > *')].map((art) => art.getBoundingClientRect())
        .every((art) => art.left >= box.left && art.right <= box.right && art.top >= box.top && art.bottom <= controls);
    }), { message: `art of the strip ${width}x${height}` }).toBe(true);
  }
});
