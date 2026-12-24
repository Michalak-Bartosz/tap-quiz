// The same bare page in an ordinary Chrome (not launched by Playwright): does a late start fail for people too?
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
const server = spawn('npx', ['vite', 'preview', '--outDir', 'node_modules/.cache/dist-shim', '--host', '127.0.0.1', '--port', '4181', '--strictPort'], { stdio: 'ignore' });
const chrome = spawn('google-chrome', ['--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync(tmpdir() + '/yt-')}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
try {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const page = await browser.contexts()[0].newPage();
  for (const [video, start] of [['aqz-KE-bpKQ', 40], ['aqz-KE-bpKQ', 140], ['aqz-KE-bpKQ', 240], ['M7lc1UVf-VE', 240], ['dQw4w9WgXcQ', 10], ['jNQXAC9IVRw', 0]]) {
    await page.goto('http://127.0.0.1:4181/tap-quiz/yt.html');
    await page.waitForFunction(() => window.YT?.Player);
    await page.evaluate(([video, start]) => new Promise((resolve) => {
      document.querySelector('#box').innerHTML = '<div id="p"></div>';
      window.player = new window.YT.Player('p', { videoId: video, playerVars: { start, controls: 0 }, events: { onReady: () => { window.player.seekTo(start, true); window.player.playVideo(); resolve(); } } });
    }), [video, start]);
    await page.waitForTimeout(12000);
    console.log(video, start, await page.evaluate(() => `state=${window.player.getPlayerState()} t=${window.player.getCurrentTime().toFixed(1)} webdriver=${navigator.webdriver}`));
  }
  await browser.close();
} finally { chrome.kill(); server.kill(); }
