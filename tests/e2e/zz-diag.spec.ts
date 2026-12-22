import { expect, test } from '@playwright/test';
import { mockDemoMedia } from './fixtures';

for (let run = 0; run < 8; run++) test(`DIAG end question remounts ${run}`, async ({ context }) => {
  test.setTimeout(45_000);
  await mockDemoMedia(context);
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  const host = await context.newPage();
  host.on('console', (m) => { if (m.text().startsWith('DIAG')) console.log(m.text()); });
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.getByLabel(/name/i).fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.evaluate(() => {
    const t0 = Date.now(); const counts: Record<string, number> = {}; (window as unknown as { __c: unknown }).__c = counts;
    new MutationObserver((records) => { for (const r of records) for (const n of r.removedNodes) { const k = (n as HTMLElement).className?.toString().slice(0, 40) || (n as HTMLElement).nodeName; counts[k] = (counts[k] ?? 0) + 1; } }).observe(document.body, { childList: true, subtree: true });
    setInterval(() => console.log('DIAG t=' + (Date.now() - t0) + ' removed=' + JSON.stringify(counts) + ' anims=' + document.getAnimations().map((a) => (a as CSSAnimation).animationName + ':' + a.playState + ':' + ((a.effect?.target as HTMLElement)?.className ?? '')).join('|')), 1000);
  });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phone.locator('.answer-option').first().click();
  console.log('DIAG html=' + (await host.locator('.stage-question').first().evaluate((e) => e.outerHTML.slice(0, 600)).catch(() => 'none')));
  const t1 = Date.now();
  await host.getByRole('button', { name: /End question/ }).click({ timeout: 8000 }).then(() => console.log(`DIAG run${run} click ok ${Date.now() - t1}ms`)).catch(async (e) => {
    console.log(`DIAG run${run} click FAILED ` + String(e).slice(0, 300));
    console.log('DIAG detail ' + await host.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /End question/.test(x.textContent ?? '')); if (!b) return 'no button'; const r1 = b.getBoundingClientRect(); return JSON.stringify({ r1, anims: b.getAnimations().map((a) => (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName), connected: b.isConnected }); }));
  });
});
