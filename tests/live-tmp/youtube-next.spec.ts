import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium, devices, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, seedQuiz } from '../e2e/helpers/room';

const VIDEO = process.env.VIDEO ?? 'aqz-KE-bpKQ';
const clip = (id: string, mode: string | undefined, start: number) => ({
  id, text: `Clip ${id}`, options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 120,
  audioSourceType: 'youtube', youtubeVideoId: VIDEO, audioStartSec: start, audioDurationSec: 60, ...(mode ? { youtubeMode: mode } : {}),
});

test('next questions with real YouTube', async () => {
  test.setTimeout(300_000);
  const chrome = spawn('google-chrome', ['--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(tmpdir() + '/yt-')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://127.0.0.1:4181/tap-quiz/' });
  await context.addInitScript(() => window.addEventListener('message', (event) => {
    if (typeof event.data === 'string' && /"event":"onError"/.test(event.data)) console.log('YT', event.data);
  }));
  await seedQuiz(context, [clip('q1', undefined, 40), clip('q2', 'audio', 140), clip('q3', 'video', 240), clip('q4', undefined, 340)], { title: 'Next quiz', rules: null });
  const host = await openQuiz(context, 'Next quiz');
  host.on('console', (message) => console.log('console', message.type(), message.text().slice(0, 300)));
  const link = await createRoom(host);
  const other = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4181/tap-quiz/' });
  await joinPhone(other, link, 'Ola', { viewport: null });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (let index = 0; index < 4; index += 1) {
    for (const wait of [5000, 20000]) {
      await host.waitForTimeout(wait);
      console.log('Q', index + 1, (await Promise.all(host.frames().filter((f) => f.url().includes('/embed/')).map((f) => f.evaluate(() => { const v = document.querySelector('video'); return `ready=${v?.readyState} t=${v?.currentTime?.toFixed(1)} paused=${v?.paused}`; }).catch(() => 'gone')))).join(' / '), await host.evaluate(() => ({
        text: document.querySelector('.host-question-body')?.textContent?.slice(0, 120),
        iframes: [...document.querySelectorAll('iframe')].map((f) => `${f.id || '-'}:${new URL(f.src).pathname}:${Math.round(f.getBoundingClientRect().x)}`),
        scripts: document.querySelectorAll('script[src*="youtube"]').length,
      })));
    }
    if (index === 99) {
      const toggle = host.locator('.youtube-reveal-toggle');
      if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
      await host.waitForTimeout(1500);
      for (const frame of host.frames()) {
        if (!frame.url().includes('/embed/')) continue;
        console.log('frame', JSON.stringify(await frame.evaluate(() => { const v = document.querySelector('video'); return { t: v?.currentTime, paused: v?.paused, ready: v?.readyState, error: v?.error?.code, cls: document.querySelector('.html5-video-player')?.className, text: document.body.innerText.slice(0, 300) }; }).catch((e) => String(e))));
      }
      await host.screenshot({ path: 'test-results/youtube-q2.png' });
    }
    await host.getByRole('button', { name: /End question/ }).click();
    await host.waitForTimeout(1500);
    await host.getByRole('button', { name: /Next question|See final podium/ }).click();
  }
  await context.close(); await other.close(); await browser.close(); chrome.kill();
});
