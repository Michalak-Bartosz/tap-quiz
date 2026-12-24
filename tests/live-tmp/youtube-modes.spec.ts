import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium, devices, expect, test, type Page } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from '../e2e/helpers/room';

// Real YouTube: switching the player's view in the middle of a clip must not restart it or let the picture show through.
const SHOTS = 'test-results/youtube-modes';
const VIDEO = 'aqz-KE-bpKQ';
const clip = (id: string, mode: string | undefined, start: number) => ({
  id, text: `Clip ${id}`, options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 120,
  audioSourceType: 'youtube', youtubeVideoId: VIDEO, audioStartSec: start, audioDurationSec: 90, ...(mode ? { youtubeMode: mode } : {}),
});
const QUESTIONS = [clip('both', undefined, 40), clip('audio', 'audio', 140), clip('video', 'video', 240), clip('both2', undefined, 340), clip('audio2', 'audio', 440)];
const MODES = ['both', 'audio', 'video', 'both', 'audio'];

// YouTube refuses to stream the middle of a video to a Chrome launched for automation, so this drives an ordinary one.
async function ordinaryChrome() {
  const chrome = spawn('google-chrome', ['--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(tmpdir() + '/yt-')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  return { browser, close: async () => { await browser.close(); chrome.kill(); } };
}

async function embed(page: Page) {
  for (const frame of page.frames()) {
    if (!frame.url().includes('/embed/')) continue;
    const element = await frame.frameElement().catch(() => null);
    const box = await element?.boundingBox();
    if (box && box.x > -1000) return { frame, box };
  }
  return null;
}
const media = async (page: Page) => (await embed(page))?.frame.evaluate(() => {
  const video = document.querySelector('video');
  return { t: video ? Math.round(video.currentTime * 10) / 10 : -1, paused: video?.paused ?? true, muted: (video?.muted ?? true) || video?.volume === 0, ad: document.querySelector('.ad-showing') !== null };
}).catch(() => null);
const view = (page: Page) => page.evaluate(() => {
  const iframe = [...document.querySelectorAll('iframe')].find((f) => f.getBoundingClientRect().x > -1000);
  const box = iframe?.getBoundingClientRect();
  const hits = box ? [0.02, 0.25, 0.5, 0.75, 0.98].flatMap((x) => [0.03, 0.5, 0.97].map((y) => document.elementFromPoint(box.x + box.width * x, box.y + box.height * y))) : [];
  return {
    cinema: document.querySelector('.is-cinema') !== null,
    cover: document.querySelector('.youtube-cover.is-on') !== null, masks: document.querySelector('.youtube-masks.is-on') !== null,
    bare: hits.filter((hit) => hit?.tagName === 'IFRAME').length, controls: document.querySelector('.youtube-controls')?.className.replace('youtube-controls', '').trim(),
    size: box ? `${Math.round(box.width)}x${Math.round(box.height)}@${Math.round(box.x)},${Math.round(box.y)}` : 'none',
    iframes: document.querySelectorAll('iframe').length,
  };
});

for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
  test(`view switching with real YouTube at ${size.width}`, async () => {
    test.setTimeout(600_000);
    const chrome = await ordinaryChrome();
    const { browser } = chrome;
    mkdirSync(SHOTS, { recursive: true });
    const context = await browser.newContext({ viewport: size, baseURL: 'http://127.0.0.1:4181/tap-quiz/' });
    await context.addInitScript(() => window.addEventListener('message', (event) => { if (typeof event.data === 'string' && event.data.includes('"event":"onError"')) console.log('YT', Date.now(), event.data); }));
    context.on('console', (message) => { if (message.text().startsWith('YT ')) console.log(message.text()); });
    await seedQuiz(context, QUESTIONS, { title: 'Switch quiz', rules: null });
    const host = await openQuiz(context, 'Switch quiz');
    const link = await createRoom(host);
    const other = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4181/tap-quiz/' });
    await joinPhone(other, link, 'Ola', { viewport: null });
    await host.bringToFront();
    await host.getByRole('button', { name: /Start game/ }).click();

    for (const [index, mode] of MODES.entries()) {
      const start = QUESTIONS[index].audioStartSec;
      const began = Date.now();
      await expect.poll(async () => { const m = await media(host); return !!m && !m.ad && !m.paused && m.t >= start && m.t < start + 60; }, { timeout: 45_000, message: `clip ${index} plays` }).toBe(true);
      let last = (await media(host))!.t;
      let shot = 0;
      const problems: string[] = [];
      const check = async (label: string, { playing = true, jump = 0 } = {}) => {
        const m = (await media(host)) ?? { t: -99, paused: true, muted: true, ad: false }; const v = await view(host);
        console.log(size.width, index, mode, label, JSON.stringify(m), JSON.stringify(v));
        await host.screenshot({ path: `${SHOTS}/${size.width}-q${index}-${String(shot++).padStart(2, '0')}-${label}.png` });
        if (m.t < last + jump - 1.5 || m.t > last + jump + 6) problems.push(`${label}: time ${last} -> ${m.t}`);
        if (m.paused === playing) problems.push(`${label}: paused=${m.paused}`);
        if (mode === 'audio' && (!v.cover || v.bare)) problems.push(`${label}: sound-only picture shows (cover=${v.cover}, bare=${v.bare})`);
        if (mode === 'video' && !m.muted) problems.push(`${label}: picture-only clip has sound`);
        if (mode !== 'video' && m.muted) problems.push(`${label}: muted`);
        last = m.t;
      };
      console.log('clip', index, 'playing after', Date.now() - began, 'ms');
      await check('start');
      await host.waitForTimeout(5000);
      last = (await media(host))!.t;
      await check('settled');
      await host.keyboard.press('f'); await host.waitForTimeout(150); await check('f-at-once');
      await host.waitForTimeout(1200); await check('f-later');
      await host.locator('.cinema-toggle').click(); await host.waitForTimeout(800); await check('button');
      await host.locator('.cinema-toggle').click(); await host.keyboard.press('Space'); await host.waitForTimeout(900); await check('click-then-space', { playing: false });
      if (!(await media(host))!.paused) { await host.evaluate(() => (document.activeElement as HTMLElement).blur()); await host.keyboard.press('Space'); await host.waitForTimeout(900); }
      await host.keyboard.press('f'); await host.waitForTimeout(900); await check('paused-f', { playing: false });
      await host.waitForTimeout(4000); await check('paused-long', { playing: false });
      await host.keyboard.press('f'); await host.keyboard.press('Space'); await host.waitForTimeout(400); await check('resume-after-f');
      await host.keyboard.press('f'); await host.keyboard.press('ArrowRight'); await host.waitForTimeout(900); await check('f+seek', { jump: 5 });
      await host.keyboard.press('f'); await host.keyboard.press('ArrowLeft'); await host.waitForTimeout(900); await check('f+back', { jump: -5 });
      for (let i = 0; i < 6; i += 1) { console.log('press', i, Date.now()); await host.keyboard.press('f'); await host.waitForTimeout(120); }
      await host.waitForTimeout(600); await check('f-hammered');
      await host.keyboard.press('Escape'); await host.waitForTimeout(600); await check('escape');
      // R starts over on purpose.
      await host.keyboard.press('r'); await host.waitForTimeout(1500); last = start; await check('replay');
      await host.keyboard.press('f'); await host.waitForTimeout(700); await check('replay-f');
      console.log('PROBLEMS', size.width, index, mode, JSON.stringify(problems));
      await host.getByRole('button', { name: /End question/ }).click();
      await host.waitForTimeout(1500);
      await host.screenshot({ path: `${SHOTS}/${size.width}-q${index}-result.png` });
      await host.getByRole('button', { name: /Next question|See final podium/ }).click();
    }
    await context.close(); await other.close(); await chrome.close();
  });
}
