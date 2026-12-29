import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { png } from './helpers/media';
import { createRoom, halfMinute, joinPhone, openQuiz, openRoom, question, seedQuiz } from './helpers/room';
import { stubYouTube, youtube } from './helpers/youtube';

async function room(context: BrowserContext, options: object, phoneClockSkewMs = 0) {
  const questions = halfMinute('2 + 2?', '3 + 3?');
  await seedQuiz(context, questions, { title: 'Ready quiz', rules: { getReady: true, ...options } });
  const host = await openQuiz(context, 'Ready quiz');
  const link = await createRoom(host);
  const skewClock = async (phone: Page) => {
    if (phoneClockSkewMs) {
      await phone.addInitScript((skew) => {
        const real = Date.now.bind(Date);
        const clock = window as unknown as { __skew: number };
        clock.__skew = skew;
        Date.now = () => real() + clock.__skew;
      }, phoneClockSkewMs);
    }
  };
  const phone = await joinPhone(context, link, 'Ola', { before: skewClock });
  await host.bringToFront();
  return { host, phone };
}

test('a 3-2-1 runs on the Host and the phone before the question opens, and answers wait for it', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.get-ready')).toBeVisible();
  await expect(host.locator('.get-ready-count')).toHaveText(/^[123]$/);
  await expect(phone.locator('.get-ready')).toBeVisible({ timeout: 10_000 });
  await expect(host.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?', { timeout: 10_000 });
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
  await phone.locator('.answer-option').nth(1).click();
  await expect(phone.locator('.answer-status')).toContainText('sent', { ignoreCase: true });
});

test('with the countdown switched off the question opens at once', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.stage-question h2')).toHaveText('2 + 2?');
  await expect(host.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.get-ready')).toHaveCount(0);
});

test('a phone whose clock runs ahead never gets stuck on "Get ready" when the countdown is off', async ({ context }) => {
  const { host, phone } = await room(context, { autoEndWhenAllAnswered: false, getReady: false }, 250);
  // The phone measured the Host's clock while it ran ahead; now its own clock drifts back, so its idea of the Host's time lags a little.
  await phone.evaluate(() => { (window as unknown as { __skew: number }).__skew = 100; });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answer-option').first()).toBeVisible({ timeout: 10_000 });
  await expect(phone.locator('.get-ready')).toHaveCount(0);
  await expect(phone.locator('.answer-option').first()).toBeEnabled();
});

/** Whether the Host's card ends at the bottom of the window, which then needs no scrolling. */
async function expectFullCard(host: Page, sizes: ReadonlyArray<readonly [number, number]>) {
  for (const [width, height] of sizes) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => host.evaluate(() => {
      const gap = innerHeight - document.querySelector('.roster-panel')!.getBoundingClientRect().bottom;
      const scroll = document.documentElement.scrollHeight - innerHeight;
      return gap >= 0 && gap <= innerHeight * 0.05 && scroll <= 0 ? 'full' : `gap ${Math.round(gap)}, scroll ${scroll}`;
    }), { message: `${width}x${height}` }).toBe('full');
  }
}

const CLIP = 'https://media.test/clip.webm';
/** Serves the short test video at `CLIP`. */
const serveClip = (context: BrowserContext) => {
  const file = readFileSync(new URL('./assets/red-clip.webm', import.meta.url));
  return context.route(CLIP, (route) => route.fulfill({ body: file, contentType: 'video/webm' }));
};

// The panel around the number used to end right under it before a picture or a clip, and in a narrow or low window; the
// question after it ended under its content.
for (const [name, extra] of [['a text', {}], ['a picture', { imageUrl: png(600, 200) }], ['a clip', { audioSourceType: 'url', audioUrl: CLIP, audioStartSec: 0 }]] as const) {
  test(`the Host card fills the window during the countdown and ${name} question after it`, async ({ context }) => {
    await serveClip(context);
    const { host, link } = await openRoom(context, [question('2 + 2?', extra)], { rules: { getReady: true, autoEndWhenAllAnswered: false } });
    await joinPhone(context, link, 'Ola');
    await host.bringToFront();
    // The Host's clock stands still, so the countdown stays on screen while the window changes.
    await host.evaluate(() => {
      const real = Date.now;
      const now = real();
      Date.now = () => now;
      Object.assign(window, { resume: () => { Date.now = real; } });
    });
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(host.locator('.get-ready')).toBeVisible();
    await expectFullCard(host, [[1920, 1080], [1280, 600], [800, 600], [390, 844], [844, 390]]);

    await host.evaluate(() => (window as unknown as { resume: () => void }).resume());
    await expect(host.locator('.host-question-body')).toBeVisible();
    // Sizes the question fits without scrolling.
    await expectFullCard(host, [[1920, 1080], [1280, 720], [1024, 768], [768, 1024]]);
  });
}

test('the next question stays out of the Host page during its countdown, and the start sounds when it opens', async ({ context }) => {
  const { host } = await room(context, { autoEndWhenAllAnswered: false });
  await host.evaluate(() => {
    const events: string[] = [];
    Object.assign(window, { events });
    // Everything put on the page counts, also what one render adds and the next takes back.
    new MutationObserver((records) => {
      for (const node of records.flatMap((record) => [...record.addedNodes])) {
        if (!(node instanceof Element)) continue;
        for (const name of ['get-ready', 'host-question-body']) if (node.matches(`.${name}`) || node.querySelector(`.${name}`)) events.push(name);
      }
    }).observe(document.body, { childList: true, subtree: true });
    // The second note of the "start" sound (C6): no other sound has it.
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      const oscillator = create.call(this);
      const set = oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
      oscillator.frequency.setValueAtTime = (frequency, time) => {
        if (frequency === 1046.5) events.push('start sound');
        return set(frequency, time);
      };
      return oscillator;
    };
  });
  const events = () => host.evaluate(() => (window as unknown as { events: string[] }).events);
  const clearEvents = () => host.evaluate(() => { (window as unknown as { events: string[] }).events.length = 0; });
  const opened = ['get-ready', 'host-question-body', 'start sound'];

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-body')).toBeVisible();
  await expect.poll(events).toEqual(opened);

  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.getByRole('button', { name: /Next question/ })).toBeVisible();
  await clearEvents();
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.host-question-body')).toBeVisible();
  await expect.poll(events).toEqual(opened);
});

test('projector mode draws no ring around the heading that takes the focus at the countdown', async ({ context }) => {
  const { host } = await room(context, { autoEndWhenAllAnswered: false });
  await host.getByRole('button', { name: 'Projector mode' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.get-ready')).toBeVisible();
  const heading = host.getByRole('heading', { level: 1 });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'none');
});

/** Holds the Host's clock, so the countdown stays on screen until `release`. */
async function holdClock(host: Page) {
  await host.evaluate(() => {
    const real = Date.now.bind(Date);
    const now = real();
    Object.assign(window, { release: () => { Date.now = real; } });
    Date.now = () => now;
  });
  return () => host.evaluate(() => (window as unknown as { release: () => void }).release());
}

// The second run: YouTube cuts the first embed short (error 5) while it warms up, and the next one warms up in its place.
for (const cut of [0, 1]) {
  test(`a YouTube clip loads and buffers unheard behind the countdown, and that player plays it when the question opens (cut embeds: ${cut})`, async ({ context }) => {
    await stubYouTube(context, { cut });
    const clip = question('Which song?', { audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioEndSec: 15 });
    const { host, link } = await openRoom(context, [clip], { rules: { getReady: true, autoEndWhenAllAnswered: false } });
    await joinPhone(context, link, 'Ola');
    await host.bringToFront();
    const release = await holdClock(host);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(host.locator('.get-ready')).toBeVisible();
    // It played once, muted, and waits at its start.
    await expect.poll(() => youtube(host).read()).toMatchObject({ created: 1 + cut, playing: false, muted: true });
    expect((await youtube(host).read()).starts).toBeGreaterThan(0);
    await expect(host.locator('.youtube-player')).toBeHidden();
    await expect(host.locator('.stage-question')).toHaveCount(0);
    await expect(host.getByRole('button', { name: /Skip audio|Cinema mode|Show answers/ })).toHaveCount(0);
    // The clip's keys wait for the question too.
    await host.keyboard.press('Space');
    expect((await youtube(host).read()).playing).toBe(false);

    await release();
    await expect(host.locator('.youtube-player.is-playing')).toBeVisible();
    await expect.poll(() => youtube(host).read()).toMatchObject({ created: 1 + cut, playing: true, muted: false });
  });
}

test('a video file loads behind the countdown and plays when the question opens', async ({ context }) => {
  await serveClip(context);
  const clip = question('Which film?', { audioSourceType: 'url', audioUrl: CLIP, audioStartSec: 0 });
  const { host, link } = await openRoom(context, [clip], { rules: { getReady: true, autoEndWhenAllAnswered: false } });
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  const release = await holdClock(host);
  await host.getByRole('button', { name: /Start game/ }).click();
  const video = host.locator('video');
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(3);
  expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
  await expect(video).toBeHidden();

  await release();
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
});
