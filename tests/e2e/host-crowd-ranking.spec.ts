import { expect, test } from '@playwright/test';
import { TALL_PHONE, createRoom, joinPhone, openSetup, question } from './helpers/room';

test('the ranking of twelve Players fits a 720p Host screen', async ({ context }) => {
  test.setTimeout(180_000);
  const host = await openSetup(context, [question('2 + 2?'), question('3 + 3?')]);
  await host.setViewportSize({ width: 1280, height: 720 });
  const link = await createRoom(host);
  for (let index = 1; index <= 12; index += 1) await joinPhone(context, link, `Player ${index}`, { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  const rows = host.locator('.stage-scores > div');
  await expect(rows).toHaveCount(12);
  for (const [width, height] of [[1280, 720], [1024, 768], [1920, 1080]]) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${width}x${height}` }).toBeLessThanOrEqual(1);
  }
  await expect(rows.last()).toBeInViewport();
});
