import { expect, test, type Locator } from '@playwright/test';
import { TALL_PHONE, createRoom, joinPhone, openPhone, openSetup, question } from './helpers/room';

const bottom = async (element: Locator) => { const box = (await element.boundingBox())!; return box.y + box.height; };
const top = async (element: Locator) => (await element.boundingBox())!.y;

test('a team lobby and the correct order fit a laptop screen', async ({ context }) => {
  const order = question('Order the planets', { kind: 'ORDERING', options: ['Mercury', 'Venus', 'Earth', 'Mars'], correctOptionIndex: 0 });
  const host = await openSetup(context, [order]);
  await host.setViewportSize({ width: 1366, height: 768 });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const name of ['Ada', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn']) await joinPhone(context, link, name, { viewport: TALL_PHONE, team: 0 });
  await expect(host.locator('.roster-player')).toHaveCount(6);

  // The teams scroll inside the roster: the pinned buttons start below them, not on top of them.
  await host.bringToFront();
  expect(await bottom(host.locator('.team-lobby'))).toBeLessThanOrEqual(await top(host.locator('.lobby-start .team-control-row')) + 1);

  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  // The only question: the game is decided, so the teams can no longer be changed.
  await expect(host.getByRole('button', { name: 'Balance teams' })).toHaveCount(0);
  await expect(host.getByRole('button', { name: 'Shuffle teams' })).toHaveCount(0);
  await expect(host.getByText('Manage players and teams')).toBeVisible();
  // Beside the ranking every item stays a single line.
  const items = host.locator('.host-order-list li');
  await expect(items).toHaveCount(4);
  await expect.poll(() => items.evaluateAll((list) => Math.max(...list.map((item) => item.getBoundingClientRect().height)))).toBeLessThan(70);
});

test('joining a team game on a phone held sideways keeps the team picker clear of the Join button', async ({ context }) => {
  const host = await openSetup(context);
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ada', { viewport: { width: 844, height: 390 } });
  const picker = phone.getByRole('button', { name: /Choose your team/ });
  await expect(picker).toBeVisible();
  expect(await bottom(picker)).toBeLessThanOrEqual(await top(phone.getByRole('button', { name: /Join/ })));
});
