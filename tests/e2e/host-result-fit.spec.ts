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

type Room = { players: number; longNames?: boolean; names?: readonly string[]; teams?: number; answered?: boolean; extra?: Record<string, unknown>; lives?: number; text: string; options: string[]; withPicture?: boolean };

async function result(context: BrowserContext, { players, longNames, names, teams, text, options, withPicture = true, answered, extra, lives = longNames || names ? 3 : 0 }: Room): Promise<Page> {
  const host = await openSetup(context, [question(text, { options, ...(withPicture ? picture : {}), ...extra }), question('And the next one?')],
    { rules: { autoEndWhenAllAnswered: false, getReady: false, lives } });
  if (teams) {
    await host.locator('.radio-card').nth(1).click();
    await choose(host, 'Number of teams', new RegExp(`^${teams} `));
  }
  const link = await createRoom(host);
  const phones: Page[] = [];
  for (let index = 0; index < players; index += 1) {
    phones.push(await joinPhone(context, link, names?.[index] ?? (longNames ? `${'W'.repeat(10)} Konstan${index}`.slice(0, 20) : `Player ${index}`), teams ? { team: index % teams } : {}));
  }
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  // Points make the two numbers of a ranking row as wide as they get in a real game.
  if (answered) {
    for (const phone of phones) await phone.locator('.answer-option').nth(1).dispatchEvent('click');
    await expect(host.locator('.active-player-list > li.answered')).toHaveCount(players);
  }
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

// "Opera w Sydney" ended in an ellipsis in a quarter of a 1024x600 window: the room could not read the wrong answers.
for (const withPicture of [true, false]) test(`short answers are read whole on a small result ${withPicture ? 'beside a picture' : 'without a picture'}`, async ({ context }) => {
  const host = await result(context, { players: 6, text: 'What is this?', options: ['The Eiffel Tower', 'The Colosseum', 'Sydney Opera House', 'Big Ben clock'], withPicture });
  const cut = () => host.locator('.distribution-row > span').evaluateAll((spans) => spans
    .filter((span) => span.scrollWidth > span.clientWidth + 1 || span.scrollHeight > span.clientHeight + 2).map((span) => span.textContent));
  for (const size of ['1024x600', '1024x600P', '960x700', '1280x720P']) {
    await expectFits(host, [size]);
    await expect.poll(cut, { message: size }).toEqual([]);
  }
});

// Beside a picture the ranking of seven or more read down two columns too narrow for a name: "Aleksand ra…" on a 1280x800 laptop.
test('long names with hearts stay readable in a two-column ranking beside a picture', async ({ context }) => {
  test.slow();
  const names = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Katarzyna Nowakowska', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Krzysztof Wozniakows', 'Weronika Szymanska', 'Przemyslaw Mazurek'];
  const host = await result(context, { players: names.length, names, answered: true, text: 'What is this?', options: ['Cat', 'Dog', 'Fox', 'Owl'] });
  const cut = () => host.locator('.stage-scores > div > strong').evaluateAll((names) => names
    .filter((name) => name.scrollHeight > name.clientHeight + 2 || name.scrollWidth > name.clientWidth + 1).map((name) => name.textContent));
  for (const size of ['1280x720', '1280x800', '1920x1080']) {
    await expectFits(host, [size]);
    await expect.poll(cut, { message: size }).toEqual([]);
  }
});

// The right order with long items stood in three slim cards, and six rows of ranking under the picture passed a 1080p window.
test('a long correct order beside a picture and six Players', async ({ context }) => {
  test.slow();
  const options = ['The Eiffel Tower in Paris, the capital of France', 'The Colosseum in Rome, an ancient amphitheatre', 'The Opera House in Sydney, above the harbour', 'The clock tower of Big Ben in London, England'];
  const names = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Krzysztof Wozniakows', 'Katarzyna Nowakowska'];
  const host = await result(context, { players: names.length, names, text: 'Put the landmarks in the order they were built.', options, extra: { kind: 'ORDERING', correctOptionIndex: 0 }, lives: 0 });
  await expectFits(host, ['1920x1080', '3840x2160', '1024x600', '1280x720']);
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

// Three items near the limit stood two to a row on a television, a dozen lines each, and the last went under the buttons.
test('the correct order of items as long as the editor allows ends above the buttons on a television', async ({ context }) => {
  const items = ['A', 'B', 'C', 'D'].map((letter) => `${letter} ${'and some more ordinary words '.repeat(6)}`.slice(0, 150));
  const host = await result(context, { players: 1, text: `${QUESTION} ${QUESTION} ${QUESTION}`.slice(0, 300), options: items, withPicture: false, extra: { kind: 'ORDERING', correctOptionIndex: 0 } });
  for (const size of ['1920x1080', '1366x768', '1280x720', '1024x768']) {
    const [width, height] = size.split('x').map(Number);
    await host.setViewportSize({ width, height });
    const actions = (await host.locator('.summary-actions').boundingBox())!;
    await expect.poll(async () => {
      const last = (await host.locator('.host-order-list li').last().boundingBox())!;
      return last.y + last.height;
    }, { message: size }).toBeLessThanOrEqual(actions.y + 1);
  }
});

// Beside a big picture the ranking kept 22.5rem: on a laptop or a 1024 px projector ordinary names broke mid-word.
for (const lives of [0, 3]) test(`ordinary names stay on one line beside a big picture${lives ? ' with hearts' : ''}`, async ({ context }) => {
  const host = await result(context, { players: 3, names: ['Aleksandra', 'Maximilian', 'Zuzanna'], lives, text: 'What is this?', options: ['Cat', 'Dog', 'Fox', 'Owl'] });
  await expect(host.locator('.host-stage.is-picture-first')).toBeVisible();
  for (const size of ['1024x768', '960x700', '1024x768P', '1280x720P', '1366x768P']) {
    await expectFits(host, [size]);
    await expect.soft.poll(() => host.locator('.stage-scores strong').evaluateAll((names) => names.filter((name) => {
      const text = document.createRange();
      text.selectNodeContents(name.firstChild!);
      return new Set([...text.getClientRects()].map((line) => Math.round(line.top))).size > 1;
    }).length), size).toBe(0);
  }
});

// A browser window on a 1366x768 laptop is 650 px high: the second of two Players stood under the pinned buttons.
test('a result of two Players fits the browser window of a small laptop', async ({ context }) => {
  const host = await result(context, { players: 2, text: 'Which of these animals are mammals?', options: ['Dolphin', 'Shark', 'Bat', 'Penguin'], withPicture: false, extra: { kind: 'MULTI', correctOptionIndex: 0, correctOptionIndexes: [0, 2] } });
  await expectFits(host, ['1366x650', '1280x690', '1366x643', '1536x700']);
});
