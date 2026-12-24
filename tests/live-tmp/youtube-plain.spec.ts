import { test } from '@playwright/test';

// No app: one YouTube player after another on a bare page, ended the ways the app ends one.
const end: Record<string, { page: string; starts: number[]; app: boolean; video?: string }> = {
  'first player late in the video': { page: 'yt.html', starts: [240], app: true },
  'growing start, again': { page: 'yt.html', starts: [40, 140, 240], app: true },
  'growing start, bare settings and seek': { page: 'yt.html', starts: [40, 140, 240], app: false },
  'growing start, another long video': { page: 'yt.html', starts: [40, 140, 240], app: true, video: 'M7lc1UVf-VE' },
  'growing start, music video': { page: 'yt.html', starts: [10, 60, 110], app: true, video: 'dQw4w9WgXcQ' },
};
for (const [name, setup] of Object.entries(end)) {
  test(`plain page: ${name}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('http://127.0.0.1:4181/tap-quiz/' + setup.page);
    await page.waitForFunction(() => (window as any).YT?.Player);
    for (let index = 0; index < setup.starts.length; index += 1) {
      await page.evaluate(([start, app, video]) => new Promise<void>((resolve) => {
        const w = window as any;
        const box = document.querySelector('#box')!;
        box.innerHTML = '';
        w.player?.destroy();
        setTimeout(() => {
          box.innerHTML = '<div id="p"></div>';
          const playerVars = app ? { start: start as number, end: (start as number) + 60, playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, cc_lang_pref: 'en', hl: 'en' } : { controls: 0 };
          w.player = new w.YT.Player('p', { videoId: video as string, playerVars, events: { onReady: () => { w.player.seekTo(start, true); w.player.playVideo(); resolve(); }, onStateChange: ({ data }: { data: number }) => { if (app && data === 1) w.player.unloadModule('captions'); } } });
        }, 1000);
      }), [setup.starts[index], setup.app, setup.video ?? 'aqz-KE-bpKQ'] as const);
      await page.waitForTimeout(6000);
      console.log(name, index, await page.evaluate(() => { const w = window as any; return `state=${w.player.getPlayerState()} t=${w.player.getCurrentTime().toFixed(1)}`; }));
    }
  });
}
