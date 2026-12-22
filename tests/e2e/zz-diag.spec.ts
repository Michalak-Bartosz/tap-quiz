import { expect, test } from '@playwright/test';
import { mockDemoMedia } from './fixtures';

test('DIAG end question remounts', async ({ context }) => {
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
  await phone.getByLabel(/name/i).fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await host.evaluate(() => {
    const t0 = Date.now(); const counts: Record<string, number> = {};
    new MutationObserver((records) => { for (const r of records) for (const n of r.removedNodes) { const k = (n as HTMLElement).className?.toString().slice(0, 40) || (n as HTMLElement).nodeName; counts[k] = (counts[k] ?? 0) + 1; } }).observe(document.body, { childList: true, subtree: true });
    setInterval(() => console.log('DIAG t=' + (Date.now() - t0) + ' removed=' + JSON.stringify(counts) + ' anims=' + document.getAnimations().map((a) => (a as CSSAnimation).animationName + ':' + a.playState + ':' + ((a.effect?.target as HTMLElement)?.className ?? '')).join('|')), 1000);
  });
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.waitForTimeout(8000);
  console.log('DIAG html=' + (await host.locator('.stage-question').first().evaluate((e) => e.outerHTML.slice(0, 600)).catch(() => 'none')));
  await host.getByRole('button', { name: /End question/ }).click({ timeout: 5000 }).catch((e) => console.log('DIAG click failed ' + String(e).slice(0, 200)));
});
