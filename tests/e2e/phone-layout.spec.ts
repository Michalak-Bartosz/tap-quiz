import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createRoom, joinPhone, openSetup, question, seedQuiz } from './helpers/room';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });

const NAMES = ['Alexandra Montgomery', 'Bart'];

async function openGame(context: BrowserContext): Promise<{ host: Page; players: Page[] }> {
  await seedQuiz(context, [
      { id: 'q1', text: 'Name a city', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 60, delivery: 'buzzer', buzzer: {} },
    ], { title: 'Phone layout', rules: null });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Phone layout' }).locator('.quiz-select').click();
  await host.locator('.quiz-card.selected .quiz-launch').click();
  await host.getByRole('button', { name: 'Create Room' }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const players: Page[] = [];
  for (const name of NAMES) {
    const player = await joinPhone(context, link, name, { viewport: null });
    players.push(player);
  }
  return { host, players };
}

const width = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().width);

test('on a phone the judge link stays out of the way, names stay readable and the waiting buzzer keeps its size', async ({ context }) => {
  const { host, players: [first, second] } = await openGame(context);

  // The block that sticks to the bottom of the screen holds Start game only: with the link inside it covered the roster.
  await expect(host.locator('.judge-invite')).toBeVisible();
  await expect(host.locator('.lobby-start .judge-invite')).toHaveCount(0);
  // The code to show others comes first, and Start game is on screen with the number of Players, before any scrolling.
  await host.bringToFront();
  await expect(host.locator('.qr-wrap')).toBeInViewport();
  const start = host.getByRole('button', { name: 'Start game' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(start).toContainText('2 players');

  await host.getByRole('button', { name: 'Start game' }).click();
  await first.bringToFront();
  await first.locator('.buzzer-button:not([aria-disabled="true"])').click();
  await expect(first.locator('.buzzer-page[data-buzzer-state="mine"]')).toBeVisible();
  await second.bringToFront();
  await expect(second.locator('.buzzer-page[data-buzzer-state="other"]')).toBeVisible();
  expect(await second.locator('.buzzer-button').evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(150);

  await host.bringToFront();
  await host.getByRole('button', { name: 'Correct' }).click();
  await expect(host.locator('.stage-scores')).toBeVisible();
  // A name used to be squeezed to one letter per line between the rank and the points.
  expect(await width(host, '.stage-scores strong')).toBeGreaterThan(160);

  await host.getByRole('button', { name: /final podium/ }).click();
  await expect(host.locator('.final-standing-row')).toHaveCount(2);
  expect(await width(host, '.final-standing-row strong')).toBeGreaterThan(140);
});

test('a phone held sideways buzzes in without any scrolling', async ({ context }) => {
  const host = await openSetup(context, [question('Name a city', { kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer', buzzer: {} })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 844, height: 390 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.buzzer-button')).toBeVisible();
  for (const [wide, high] of [[844, 390], [568, 320]]) {
    await phone.setViewportSize({ width: wide, height: high });
    await expect.poll(() => phone.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${wide}x${high}`).toBeLessThanOrEqual(0);
  }
});

test('a phone held sideways shows all four tiles to whoever has the floor', async ({ context }) => {
  const host = await openSetup(context, [question('Which city?', { options: ['Paris', 'Rome', 'Oslo', 'Kyiv'], delivery: 'buzzer', buzzer: {} })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 844, height: 390 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.buzzer-button').click();
  await expect(phone.locator('[data-buzzer-state="mine"] .answer-option')).toHaveCount(4);
  for (const [wide, high] of [[844, 390], [568, 320]]) {
    await phone.setViewportSize({ width: wide, height: high });
    await expect.poll(() => phone.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${wide}x${high}`).toBeLessThanOrEqual(0);
  }
});

test('a phone held sideways shows the whole floor panel of a spoken answer', async ({ context }) => {
  const host = await openSetup(context, [question('Name a city', { kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer', buzzer: {} })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 844, height: 390 } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.buzzer-button').click();
  await expect(phone.locator('.buzzer-floor')).toBeVisible();
  for (const [wide, high] of [[844, 390], [568, 320]]) {
    await phone.setViewportSize({ width: wide, height: high });
    await expect.poll(() => phone.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${wide}x${high}`).toBeLessThanOrEqual(0);
  }
});

test('a song and its artist are read whole on the tiles before the phone buzzes in', async ({ context }) => {
  const options = ['Chałupy welcome to – Zbigniew Wodecki', 'Genie in a Bottle – Christina Aguilera', 'Kolorowe jarmarki – Janusz Laskowski', 'Windą do nieba – 2 plus 1'];
  const host = await openSetup(context, [question('Which song is it?', { options, delivery: 'buzzer', buzzer: {} })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  const texts = phone.locator('.answer-board.is-preview .answer-option-text');
  await expect(texts).toHaveCount(4);
  for (const [wide, high] of [[360, 640], [390, 664], [844, 390]]) {
    await phone.setViewportSize({ width: wide, height: high });
    await expect.poll(() => texts.evaluateAll((all) => all.filter((el) => el.scrollHeight - el.clientHeight > 3).map((el) => el.textContent)), `${wide}x${high}`).toEqual([]);
  }
});

test.describe('a new screen on a phone', () => {
  const long = 'This answer is long enough to wrap onto a few lines on a narrow phone, so the page has to scroll to it';
  const questions = [1, 2].map((n) => question(`Question ${n}: which of these very long answers is the right one, when the question itself takes several lines?`,
    { options: ['A', 'B', 'C', 'D'].map((letter) => `${long} ${letter}`) }));
  const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

  test('opens at its top, not where the last tap was, in a game', async ({ context }) => {
    const host = await openSetup(context, questions);
    const ola = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 320, height: 568 } });
    await host.getByRole('button', { name: /Start game/ }).click();
    await ola.locator('.answer-option').nth(3).click();
    expect(await scrolled(ola)).toBeGreaterThan(0);
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(ola.locator('.result-page')).toBeVisible();
    await expect.poll(() => scrolled(ola)).toBe(0);
  });

  test('opens at its top, not where the last tap was, in Practice', async ({ context }) => {
    await seedQuiz(context, questions);
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 320, height: 568 });
    await phone.goto('./');
    await phone.locator('.quiz-card').filter({ hasText: 'Room quiz' }).getByRole('button', { name: /Practice/ }).click();
    await phone.getByRole('button', { name: /Start practice/ }).click();
    await expect(phone.locator('.answer-option').first()).toBeVisible();
    await expect.poll(() => scrolled(phone)).toBe(0);
    await phone.locator('.answer-option').nth(3).click();
    await phone.getByRole('button', { name: /Next/ }).click();
    await expect(phone.getByText(/Question 2: which/)).toBeVisible();
    await expect.poll(() => scrolled(phone)).toBe(0);
  });
});

// Safari and Chrome with their bars leave about 390x664: the fourth item of an ordering lay under the two pinned buttons.
test('on a phone with browser bars every item of an ordering stands above the pinned buttons', async ({ context }) => {
  const host = await openSetup(context, [question('Ułóż planety od najbliższej Słońcu do najdalszej.', { kind: 'ORDERING', options: ['Merkury', 'Wenus', 'Ziemia', 'Mars'], correctOptionIndex: 0 })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 390, height: 664 } });
  await host.bringToFront();
  await host.getByRole('button', { name: 'Start game' }).click();
  await expect(phone.locator('.order-pool button')).toHaveCount(4);
  for (const [width, height] of [[390, 664], [360, 640], [393, 727]]) {
    await phone.setViewportSize({ width, height });
    await expect.soft.poll(async () => {
      const last = (await phone.locator('.order-pool button').last().boundingBox())!;
      const buttons = (await phone.locator('.order-actions .button-primary').boundingBox())!;
      return last.y + last.height - buttons.y;
    }, { message: `${width}x${height}` }).toBeLessThanOrEqual(0);
  }
});

test('on a phone with browser bars the fourth of several correct answers stands above Send, under a question of three lines', async ({ context }) => {
  const host = await openSetup(context, [question('Które z tych piosenek nagrał zespół Perfect w latach osiemdziesiątych? Zaznacz wszystkie, które pamiętasz.', { kind: 'MULTI', options: ['Autobiografia', 'Nie płacz Ewka', 'Dorosłe dzieci', 'Chcemy być sobą'], correctOptionIndex: 0, correctOptionIndexes: [0, 1] })]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 390, height: 664 } });
  await host.bringToFront();
  await host.getByRole('button', { name: 'Start game' }).click();
  await expect(phone.locator('.answer-option')).toHaveCount(4);
  for (const [width, height] of [[390, 664], [375, 667], [393, 727]]) {
    await phone.setViewportSize({ width, height });
    await expect.soft.poll(async () => {
      const last = (await phone.locator('.answer-option').last().boundingBox())!;
      const send = (await phone.locator('.multi-send').boundingBox())!;
      return last.y + last.height - send.y;
    }, { message: `${width}x${height}` }).toBeLessThanOrEqual(0);
  }
});

// With several correct answers the preview tiles were full size and the buzzer stood partly below the screen; holding the
// floor under a question of three lines, the fourth tile did.
test('on a phone with browser bars the buzzer and, on the floor, the fourth tile stay on the screen', async ({ context }) => {
  const asked = 'Które z tych rzek przepływa przez Warszawę, Toruń i Grudziądz, a uchodzi do Bałtyku?';
  const options = ['Wisła', 'Odra', 'Warta', 'Bug'];
  const host = await openSetup(context, [
    question(asked, { options, delivery: 'buzzer', kind: 'MULTI', correctOptionIndex: 0, correctOptionIndexes: [0, 1] }),
    question(`${asked} `, { options, delivery: 'buzzer', correctOptionIndex: 0 }),
  ]);
  const phone = await joinPhone(context, await createRoom(host), 'Ola', { viewport: { width: 390, height: 664 } });
  await host.bringToFront();
  await host.getByRole('button', { name: 'Start game' }).click();
  /** How far the element reaches under the bottom of the screen. */
  const below = async (selector: string) => {
    const box = (await phone.locator(selector).last().boundingBox())!;
    return Math.round(box.y + box.height) - phone.viewportSize()!.height;
  };
  const sizes = [{ width: 390, height: 664 }, { width: 375, height: 667 }];
  for (const round of [1, 2]) {
    await expect(phone.locator('.buzzer-button')).toBeVisible();
    for (const size of sizes) {
      await phone.setViewportSize(size);
      await expect.soft.poll(() => below('.buzzer-button'), `buzzer, question ${round}`).toBeLessThanOrEqual(0);
    }
    await phone.locator('.buzzer-button[aria-disabled="false"]').click();
    await expect(phone.locator('.buzzer-page[data-buzzer-state="mine"]')).toBeVisible();
    for (const size of sizes) {
      await phone.setViewportSize(size);
      await expect.soft.poll(() => below('.answer-option'), `tiles, question ${round}`).toBeLessThanOrEqual(0);
    }
    if (round === 2) break;
    await host.getByRole('button', { name: /End question/ }).click();
    await host.getByRole('button', { name: /Next question/ }).click();
  }
});
