import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { choose } from './helpers/app';
import { pageOverflow } from './helpers/host-fit';
import { png } from './helpers/media';
import { createRoom, joinPhone, openSetup, question } from './helpers/room';

/**
 * The result on one screen: a picture, a longer question or answers, long names with hearts, a full Room and teams. Small
 * laptops, a 1024x768 projector and projector type are where the answers used to slide under the pinned buttons.
 */
const QUESTION = 'Which of these descriptions fits what you can see in the picture beside it, according to the author of the quiz?';
const LONG = ['A', 'B', 'C', 'D'].map((letter) => `${letter} ${'a very long answer '.repeat(7)}`.slice(0, 120));
const MEDIUM = ['An old lighthouse', 'A wooden windmill', 'A stone footbridge', 'A small chapel here'];
const picture = { imageUrl: png(160, 160), imageZoom: 2 };

type Room = { players: number; longNames?: boolean; teams?: number; text: string; options: string[]; withPicture?: boolean };

async function result(context: BrowserContext, { players, longNames, teams, text, options, withPicture = true }: Room): Promise<Page> {
  const host = await openSetup(context, [question(text, { options, ...(withPicture ? picture : {}) }), question('And the next one?')],
    { rules: { autoEndWhenAllAnswered: false, getReady: false, lives: longNames ? 3 : 0 } });
  if (teams) {
    await host.locator('.radio-card').nth(1).click();
    await choose(host, 'Number of teams', new RegExp(`^${teams} `));
  }
  const link = await createRoom(host);
  for (let index = 0; index < players; index += 1) {
    await joinPhone(context, link, longNames ? `${'W'.repeat(10)} Konstan${index}`.slice(0, 20) : `Player ${index}`, teams ? { team: index % teams } : {});
  }
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  return host;
}

/** `WxH`, with a `P` for projector type. */
async function expectFits(host: Page, sizes: string[]) {
  for (const size of sizes) {
    const [width, height] = size.replace('P', '').split('x').map(Number);
    await host.setViewportSize({ width, height });
    const projector = host.getByRole('button', { name: 'Projector mode' });
    if (await projector.getAttribute('aria-pressed') !== String(size.endsWith('P'))) await projector.click();
    await expect.soft.poll(() => pageOverflow(host), `${size} scrolls`).toBeLessThanOrEqual(1);
  }
}

test('a picture beside a long question and six Players', async ({ context }) => {
  await expectFits(await result(context, { players: 6, text: QUESTION, options: MEDIUM }), ['1024x768', '1280x720P', '1024x768P', '1920x1080P']);
});

test('a picture, long answers and a Room of twenty long names with hearts', async ({ context }) => {
  test.slow();
  await expectFits(await result(context, { players: 20, longNames: true, text: QUESTION, options: LONG }), ['1280x720', '1280x720P', '1024x768', '1024x768P', '1920x1080P']);
});

test('a big picture beside short texts and eight long names with hearts', async ({ context }) => {
  await expectFits(await result(context, { players: 8, longNames: true, text: 'What is this?', options: ['Cat', 'Dog', 'Fox', 'Owl'] }), ['1280x720P', '1024x768P', '1920x1080P']);
});

test('a picture in a game of four teams', async ({ context }) => {
  await expectFits(await result(context, { players: 8, teams: 4, text: 'What is this?', options: ['Cat', 'Dog', 'Fox', 'Owl'] }), ['1280x720', '1280x720P', '1024x768', '1024x768P']);
});

// The picture's height was guessed from what long texts take: a Room of thirteen saw a stamp 64px high over empty space.
for (const [name, room] of [
  ['thirteen Players', { players: 13, text: 'What is this?', options: MEDIUM }],
  ['four teams with the individual top five', { players: 8, teams: 4, text: QUESTION, options: MEDIUM }],
] as const) test(`the revealed picture takes the height a result leaves beside ${name}`, async ({ context }) => {
  test.slow();
  const host = await result(context, { ...room, options: [...room.options] });
  if ('teams' in room) await host.getByRole('button', { name: 'Show individual top 5' }).click();
  for (const size of ['1280x720', '1024x768']) {
    await expectFits(host, [size]);
    await expect.poll(async () => (await host.locator('.reveal-image .image-stage').boundingBox())!.height, { message: size }).toBeGreaterThanOrEqual(150);
  }
});

test('a long question and twelve Players without a picture', async ({ context }) => {
  await expectFits(await result(context, { players: 12, longNames: true, text: QUESTION, options: MEDIUM, withPicture: false }), ['1280x720P', '1024x768P']);
});

// A sentence of a question and answers of a few words, in the narrow column a crowded ranking leaves them.
test('a question of a sentence beside thirteen long names with hearts on a small screen', async ({ context }) => {
  test.slow();
  const host = await result(context, { players: 13, longNames: true, withPicture: false,
    text: 'Which of the buildings in the photograph was the first to be finished?',
    options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, in Italy', 'The Opera House of Sydney, Australia', 'The Big Ben clock tower in London'] });
  await expectFits(host, ['1280x720', '1024x768', '1280x720P', '1024x768P']);
});

// Under 620 px the page did not fill the window, so the picture stayed 64 px high above empty space.
test('the revealed picture takes what a result leaves on a 1024x600 screen', async ({ context }) => {
  test.slow();
  const host = await result(context, { players: 13, text: 'What is this?', options: MEDIUM });
  await expectFits(host, ['1024x600']);
  await expect.poll(async () => (await host.locator('.reveal-image .image-stage').boundingBox())!.height).toBeGreaterThanOrEqual(120);
});
