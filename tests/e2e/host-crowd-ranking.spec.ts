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

// Beside the ranking the answer has half the width: a long question, long items and a full column of names still fit.
test('the results of long questions fit a 720p Host screen beside the ranking, also in projector mode', async ({ context }) => {
  test.setTimeout(150_000);
  const host = await openSetup(context, [
    question('Which of these famous landmarks is shown in this photograph taken from the river at sunset, and in which city is it located?', {
      options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'],
    }),
    question('Put these inventions in order, from the oldest to the newest one, by the year each of them was first shown', {
      kind: 'ORDERING', correctOptionIndex: 0,
      options: ['The printing press of Gutenberg in Mainz', 'The steam engine as improved by James Watt', 'The telephone patented by Graham Bell', 'The World Wide Web invented at CERN'],
    }),
  ]);
  await host.setViewportSize({ width: 1280, height: 720 });
  const link = await createRoom(host);
  // The most Players who still read down one column.
  for (let index = 1; index <= 8; index += 1) await joinPhone(context, link, `Player ${index}`, { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const last of [false, true]) {
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.stage-scores > div')).toHaveCount(8);
    for (const projector of [false, true]) {
      if (projector) await host.getByRole('button', { name: 'Projector mode' }).click();
      for (const [width, height] of [[1280, 720], [1024, 768], [1366, 768]] as const) {
        await host.setViewportSize({ width, height });
        await expect.poll(() => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${width}x${height}${projector ? ' projector' : ''}` }).toBeLessThanOrEqual(1);
      }
      await host.setViewportSize({ width: 1280, height: 720 });
      if (projector) await host.getByRole('button', { name: 'Projector mode' }).click();
    }
    if (!last) await host.getByRole('button', { name: /Next question/ }).click();
  }
});

// Nicknames at their longest in the lobby, then a question of 200 characters with options of 100 beside a two-column ranking.
test('long names keep the lobby tiles apart, and long texts keep the results on a laptop screen', async ({ context }) => {
  test.setTimeout(180_000);
  const words = 'which of these towns lies furthest to the north of the equator '.repeat(4);
  const host = await openSetup(context, [question(words.slice(0, 200), { options: ['A', 'B', 'C', 'D'].map((letter) => `${letter} ${words}`.slice(0, 100)) }), question('2 + 2?')]);
  await host.setViewportSize({ width: 1024, height: 768 });
  const link = await createRoom(host);
  for (let index = 10; index < 20; index += 1) await joinPhone(context, link, `Wolfeschlegelstein${index}`, { viewport: TALL_PHONE });
  await host.bringToFront();
  const tiles = host.locator('.roster-panel .player-list > .roster-player');
  await expect(tiles).toHaveCount(10);
  // Nothing of a tile reaches below it, and the name keeps a readable width.
  await expect.poll(() => tiles.evaluateAll((all) => all.filter((tile) => {
    const bottom = tile.getBoundingClientRect().bottom;
    return tile.querySelector('strong')!.getBoundingClientRect().width < 100 || [...tile.children].some((part) => part.getBoundingClientRect().bottom > bottom + 1);
  }).length)).toBe(0);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.stage-scores > div')).toHaveCount(10);
  for (const projector of [false, true]) {
    if (projector) await host.getByRole('button', { name: 'Projector mode' }).click();
    for (const [width, height] of [[1280, 720], [1024, 768], [1920, 1080]] as const) {
      await host.setViewportSize({ width, height });
      await expect.poll(() => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${width}x${height}${projector ? ' projector' : ''}` }).toBeLessThanOrEqual(1);
    }
  }
});
