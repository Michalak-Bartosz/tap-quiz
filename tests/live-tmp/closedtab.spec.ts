import { test } from '@playwright/test';
import { devices } from '@playwright/test';
import { joinPhone, openRoom } from '../e2e/helpers/room';

// How long until the Host counts a closed phone as away: a real phone gets `pagehide`, not always `beforeunload`.
for (const how of ['without beforeunload', 'with beforeunload', 'navigated away'] as string[]) {
  test(`closed tab ${how}`, async ({ context, browser }) => {
    test.setTimeout(120_000);
    const { host, link } = await openRoom(context);
    const other = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4181/tap-quiz/' });
    const phone = await joinPhone(other, link, 'Ola', { viewport: null });
    const connected = () => host.evaluate(() => Object.values(JSON.parse(localStorage.getItem('tapquiz_host_session_v1')!).hostState.players as Record<string, { connected: boolean }>)[0]?.connected);
    await host.waitForTimeout(2000);
    const start = Date.now();
    if (how === 'navigated away') await phone.goto('about:blank');
    else await phone.close({ runBeforeUnload: how === 'with beforeunload' });
    while (await connected() && Date.now() - start < 60_000) await host.waitForTimeout(250);
    console.log(how, 'host noticed after', ((Date.now() - start) / 1000).toFixed(1), 's; connected =', await connected());
    await other.close();
  });
}
