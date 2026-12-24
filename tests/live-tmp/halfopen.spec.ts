import { test, type Page } from '@playwright/test';
import { joinPhone, openRoom, question } from '../e2e/helpers/room';

type Net = { __tapquizMockNet: Array<{ blackhole: () => void; restore: () => void }> };
const net = (page: Page, name: 'blackhole' | 'restore') => page.evaluate((name) => (window as unknown as Net).__tapquizMockNet.forEach((entry) => entry[name]()), name);
const status = (page: Page) => page.evaluate(() => [document.querySelector('.answer-status')?.textContent, [...document.querySelectorAll('.toast, .toast-viewport [role], [role=alert]')].map((e) => e.textContent).join(' | ')].join(' || '));

for (const who of ['phone', 'host'] as const) for (const click of [true, false]) {
  test(`half-open ${who}, retry ${click ? 'by hand' : 'by itself'}`, async ({ context }) => {
    test.setTimeout(240_000);
    const { host, link } = await openRoom(context, [question('2 + 2?', { timeLimit: 120 }), question('Next?')]);
    const phone = await joinPhone(context, link, 'Ola');
    await host.getByRole('button', { name: /Start game/ }).click();
    await phone.locator('.answering-page').waitFor();
    const start = Date.now();
    const log = async (label: string) => console.log(who, click, label, ((Date.now() - start) / 1000).toFixed(1), await status(phone));
    const target = who === 'phone' ? phone : host;
    await net(target, 'blackhole');
    await phone.getByRole('button', { name: /Retry/i }).first().waitFor({ timeout: 90_000 });
    await log('retry shown');
    await net(target, 'restore');
    if (click) await phone.getByRole('button', { name: /Retry/i }).first().click();
    let last = '';
    for (let i = 0; i < 90; i += 1) {
      await phone.waitForTimeout(500);
      const now = await status(phone);
      if (now !== last) { await log('change'); last = now; }
      if (!/locked|lost|Retry/i.test(now) && i > 30) break;
    }
    await log('end');
  });
}
