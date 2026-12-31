import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { choose } from './helpers/app';
import { pageOverflow } from './helpers/host-fit';
import { png } from './helpers/media';
import { createRoom, joinPhone, openPhone, openSetup, question } from './helpers/room';
import { fakeSerial, type FakeMaster } from './helpers/serial';
import { animationsDone } from './helpers/settle';
import { stubYouTube } from './helpers/youtube';

/**
 * What a browser window really leaves on a laptop: a 1366x768 or 1280x720 screen gives about 650px once the tabs, the address
 * bar and the task bar are taken off, a 720p projector with those bars about 610px. Only full screens were measured before,
 * so the lobby, a result and a question with hearts scrolled there and the podium's steps stood under "Play again".
 */
const NAMES = ['Aleksandra', 'Kacper', 'Zuzanna', 'Franciszek', 'Małgorzata', 'Bartek', 'Michał', 'Ola'];
const ORDER = { kind: 'ORDERING', correctOptionIndex: 0, options: ['Chrzest Polski za Mieszka I', 'Bitwa pod Grunwaldem', 'Uchwalenie Konstytucji 3 maja', 'Odzyskanie niepodległości'] };
const ASKED = 'Ułóż te wydarzenia z historii Polski od najwcześniejszego do najpóźniejszego.';

/** A Room with the players in the lobby. */
async function lobby(context: BrowserContext, players: number, { teams = 0, lives = 0, extra = ORDER as Record<string, unknown> } = {}): Promise<Page> {
  const host = await openSetup(context, [question(ASKED, extra), question('I następne?')], { rules: { getReady: false, autoEndWhenAllAnswered: false, lives } });
  if (teams) {
    await host.getByRole('radio', { name: /Team up/ }).click();
    if (teams > 2) await choose(host, 'Number of teams', new RegExp(`^${teams} `));
  }
  const link = await createRoom(host);
  for (const [index, name] of NAMES.slice(0, players).entries()) await joinPhone(context, link, name, teams ? { team: index % teams } : {});
  await host.bringToFront();
  return host;
}

/** `WxH`, with a `P` for projector type. */
async function resize(host: Page, size: string) {
  const [width, height] = size.replace('P', '').split('x').map(Number);
  await host.setViewportSize({ width, height });
  const projector = host.getByRole('button', { name: 'Projector mode' });
  if (await projector.getAttribute('aria-pressed') !== String(size.endsWith('P'))) await projector.click();
}

async function expectFits(host: Page, sizes: string[], state: string) {
  for (const size of sizes) {
    await resize(host, size);
    await expect.soft.poll(() => pageOverflow(host), `${state} scrolls at ${size}`).toBeLessThanOrEqual(1);
  }
}

/** How far the steps of the podium reach under the pinned "Play again". */
const underButtons = (host: Page) => host.evaluate(() => {
  window.scrollTo(0, 0);
  const bar = document.querySelector('.podium-next')!.getBoundingClientRect().top;
  return Math.max(...[...document.querySelectorAll('.podium-step')].map((step) => Math.round(step.getBoundingClientRect().bottom - bar)));
});

async function play(host: Page, sizes: { question: string[]; result: string[]; podium: string[] }) {
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-body')).toBeVisible();
  await expectFits(host, sizes.question, 'question');
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  await expectFits(host, sizes.result, 'result');
  await host.locator('.summary-actions .button-primary').click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.locator('.summary-actions .button-primary').click();
  await expect(host.locator('.podium-next')).toBeVisible();
  await animationsDone(host);
  for (const size of sizes.podium) {
    await resize(host, size);
    await expect.soft.poll(() => underButtons(host), `podium at ${size}`).toBeLessThanOrEqual(1);
  }
}

test('a game of eight with hearts fits the window of a laptop', async ({ context }) => {
  test.slow();
  const host = await lobby(context, 8, { lives: 3 });
  await expectFits(host, ['1366x650', '1280x650'], 'lobby');
  await play(host, { question: ['1366x650', '1280x650'], result: ['1366x650', '1280x650', '1280x610P'], podium: ['1366x650', '1280x610', '1536x730'] });
});

test('a game of four teams fits the window of a laptop', async ({ context }) => {
  test.slow();
  const host = await lobby(context, 8, { teams: 4, lives: 3 });
  await expectFits(host, ['1366x650', '1280x650'], 'lobby');
  await play(host, { question: ['1366x650'], result: ['1366x650', '1280x610P'], podium: ['1366x650', '1280x650'] });
});

test('a long order beside a picture fits a 720p projector with the browser bars', async ({ context }) => {
  const host = await lobby(context, 3, { extra: { ...ORDER, imageUrl: png(800, 500) } });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-image')).toBeVisible();
  await expectFits(host, ['1366x650', '1280x610P'], 'question');
});

// The text for screen readers in a row of a scrolled list stretched the page: hundreds of pixels of nothing under the lobby.
test('a lobby of thirteen with hardware buttons does not scroll into empty space', async ({ context }) => {
  test.slow();
  await context.addInitScript(fakeSerial);
  const host = await lobby(context, 8);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await host.getByRole('button', { name: 'Add players by button' }).click();
  for (const number of [1, 2, 3, 4, 5]) await host.evaluate((pressed) => (window as unknown as { __master: FakeMaster }).__master.press(pressed), number);
  await expect(host.locator('.roster-player')).toHaveCount(13);
  await expectFits(host, ['1024x600', '1366x650'], 'lobby');
});

test('a queue at the door of a team lobby leaves the lobby on the screen', async ({ context }) => {
  test.slow();
  const host = await openSetup(context, [question(ASKED)], { rules: { manualApproval: true } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of NAMES.slice(0, 5).entries()) {
    const phone = await openPhone(context, link, name);
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(index % 2).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await host.bringToFront();
  await expect(host.locator('.pending-join')).toHaveCount(5);
  await expectFits(host, ['1366x768', '1280x720', '1366x650'], 'lobby');
});

// Beside a picture the bars of a result are narrow: the share took the room and an ordinary name was cut to "B · Zygmunt…".
test('ordinary names are read whole in the bars of a result beside a picture', async ({ context }) => {
  const options = ['Cyprian Kamil Norwid', 'Zygmunt Krasiński', 'Władysław Reymont', 'Maria Konopnicka'];
  test.slow();
  const host = await openSetup(context, [question('Kto napisał „Pana Tadeusza”?', { options, correctOptionIndex: 1, imageUrl: png(500, 800), imageZoom: 2 }), question('I następne?')], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  const phones: Page[] = [];
  for (const name of [...NAMES, 'Ania', 'Tomek', 'Zosia', 'Julia', 'Piotrek']) phones.push(await joinPhone(context, link, name));
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const [index, phone] of phones.entries()) await phone.locator('.answer-option').nth(index % 3 ? 0 : 1).dispatchEvent('click');
  await expect(host.locator('.active-player-list > li.answered')).toHaveCount(phones.length);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  for (const size of ['1024x600', '1280x800', '1366x650']) {
    await resize(host, size);
    await expect.soft.poll(() => host.locator('.distribution-row > span:first-child').evaluateAll((labels) => labels.filter((label) => label.scrollHeight - label.clientHeight > 3).map((label) => label.textContent)), size).toEqual([]);
  }
});

// A quiz with spoken answers offers the judge's link too: with projector type it stood under the teams, past the window.
test('a team lobby with the judge’s link fits a laptop window in projector mode', async ({ context }) => {
  test.slow();
  const spoken = question('Podaj wykonawcę i tytuł tej piosenki.', { kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer' });
  const host = await openSetup(context, [spoken], { rules: { lives: 3 } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  await choose(host, 'Number of teams', /^4 /);
  const link = await createRoom(host);
  for (const [index, name] of NAMES.entries()) await joinPhone(context, link, name, { team: index % 4 });
  await host.bringToFront();
  await expect(host.locator('.judge-invite')).toBeVisible();
  await expectFits(host, ['1280x610P', '1366x650P'], 'lobby');
});

/** A question played to its result by phones that each tap one tile. */
async function result(context: BrowserContext, asked: Record<string, unknown>, players: number, { teams = false, text = ASKED } = {}): Promise<Page> {
  const host = await openSetup(context, [question(text, asked), question('I następne?')], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  if (teams) await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  const phones: Page[] = [];
  for (const [index, name] of NAMES.slice(0, players).entries()) phones.push(await joinPhone(context, link, name, teams ? { team: index % 2 } : {}));
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const [index, phone] of phones.entries()) {
    await phone.locator('.answer-option').nth(index % 4).dispatchEvent('click');
    if (asked.kind === 'MULTI') await phone.locator('.multi-send').dispatchEvent('click');
  }
  await expect(host.locator('.active-player-list > li.answered')).toHaveCount(players);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  return host;
}

// Two teams leave half of the ranking's column empty, while the picture above the answers was 64px and the bars slid under the buttons.
test('a team result with a picture and several correct answers stands above the buttons on a 720p projector', async ({ context }) => {
  const host = await result(context, { kind: 'MULTI', correctOptionIndex: 0, correctOptionIndexes: [0, 1], options: ['Adam Mickiewicz', 'Juliusz Słowacki', 'Henryk Sienkiewicz', 'Bolesław Prus'], imageUrl: png(160, 160), imageZoom: 4 }, 2, { teams: true });
  await expectFits(host, ['1280x610P', '1366x650P', '1366x650'], 'result');
  expect((await host.locator('.host-summary-body > .reveal-image').boundingBox())!.height).toBeGreaterThan(130);
});

test('the right answer is read whole in the bars beside a picture and eight names', async ({ context }) => {
  test.slow();
  const host = await result(context, { options: ['Zygmunt Krasiński', 'Cyprian Kamil Norwid', 'Władysław Reymont', 'Maria Konopnicka'], correctOptionIndex: 2, imageUrl: png(160, 160), imageZoom: 2 }, 8);
  await resize(host, '1366x650');
  await expect.poll(() => host.locator('.distribution-row > span:first-child').evaluateAll((labels) => labels.filter((label) => label.scrollHeight - label.clientHeight > 3).map((label) => label.textContent))).toEqual([]);
});

test('a result of two Players fits a 720p projector with the browser bars', async ({ context }) => {
  const host = await result(context, { options: ['Maria Konopnicka', 'Cyprian Kamil Norwid', 'Władysław Reymont', 'Zygmunt Krasiński'], correctOptionIndex: 0 }, 2);
  await expectFits(host, ['1280x610P'], 'result');
});

// Beside a picture the ranking has one narrow column; two tiles side by side broke each name into single letters.
test('a result of two Players beside a picture keeps their names whole on a 720p projector', async ({ context }) => {
  const host = await result(context, { options: ['Juliusz Słowacki', 'Adam Mickiewicz', 'Henryk Sienkiewicz', 'Bolesław Prus'], correctOptionIndex: 1, imageUrl: png(160, 160), imageZoom: 2 }, 2);
  for (const size of ['1280x610P', '1366x650P', '1024x600P']) {
    await resize(host, size);
    await expect.soft.poll(() => pageOverflow(host), `scrolls at ${size}`).toBeLessThanOrEqual(1);
    // One line of projector type is under 40 px.
    await expect.soft.poll(() => host.locator('.stage-scores > div strong').evaluateAll((names) => Math.max(...names.map((name) => name.getBoundingClientRect().height))), size).toBeLessThan(40);
  }
});

// Four bars take two rows there, and the fourth Player stood behind the pinned buttons.
test('a result of four Players beside a picture fits a 1024x600 window', async ({ context }) => {
  const host = await result(context, { options: ['Juliusz Słowacki', 'Adam Mickiewicz', 'Henryk Sienkiewicz', 'Bolesław Prus'], correctOptionIndex: 1, imageUrl: png(160, 160), imageZoom: 2 }, 4, { text: 'W którym roku odbyły się pierwsze nowożytne igrzyska olimpijskie?' });
  await expectFits(host, ['1024x600'], 'result');
});

test('a question whose text or answers take two lines fits 720p screens and televisions', async ({ context }) => {
  test.slow();
  const asked = 'Nowe zasady pisowni od 2026 roku. Jak poprawnie dokończyć zdanie „Mój kuzyn to…”?';
  const options = ['krakowianin, fan Krakowskiej drużyny', '„Nareszcie” – Męskie Granie Orkiestra', 'Ranny ptaszek, który wstaje razem z kogutem', 'Ktoś, kto pieje z zachwytu nad wszystkim'];
  const host = await openSetup(context, [question(asked, { options }), question('„Kukiriniarz” to Młodzieżowe Słowo Roku 2026. Kto to taki?', { options }), question('Który film dostał w marcu 2026 Oscara dla najlepszego filmu?', { options: ['Grzesznicy', 'Hamnet', 'Wielki Marty', 'Jedna bitwa po drugiej'] })], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of NAMES) await joinPhone(context, link, name);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  const sizes = ['1280x720', '1280x720P', '1280x610P', '1366x650', '1440x900', '1600x800', '1920x960', '1920x1080', '1920x1080P'];
  await expectFits(host, sizes, 'question');
  await host.getByRole('button', { name: /End question/ }).click();
  await host.locator('.summary-actions .button-primary').click();
  await expectFits(host, sizes, 'second question');
  await host.getByRole('button', { name: /End question/ }).click();
  await host.locator('.summary-actions .button-primary').click();
  await expectFits(host, sizes, 'two-line question with short answers');
});

test('labels of three short lines are read whole in the bars of a result on a laptop', async ({ context }) => {
  const options = ['krakowianin, fan Krakowskiej drużyny', 'krakowianin, fan krakowskiej drużyny', 'Krakowianin, fan krakowskiej drużyny', 'Krakowianin, fan Krakowskiej drużyny'];
  const host = await openSetup(context, [question('Mój kuzyn to…', { options, correctOptionIndex: 2 })], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of NAMES) await joinPhone(context, link, name);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  for (const size of ['1366x650', '1280x650', '1366x768']) {
    await resize(host, size);
    await expect.soft.poll(() => host.locator('.distribution-row > span').evaluateAll((labels) => labels.filter((label) => label.scrollHeight - label.clientHeight > 3).length), `cut labels at ${size}`).toBe(0);
  }
});

const WORDY = ['krakowianin, fan Krakowskiej drużyny', '„Nareszcie” – Męskie Granie Orkiestra', 'Ranny ptaszek, który wstaje z kogutem', 'Ktoś, kto pieje z zachwytu nad wszystkim'];
const TWO_LINES = 'Nowe zasady pisowni od 2026 roku. Jak poprawnie dokończyć to zdanie?';

test('two-line answers under a buzzer leave who has the floor on a 720p screen', async ({ context }) => {
  test.slow();
  const host = await openSetup(context, [question(TWO_LINES, { options: WORDY })], { rules: { getReady: false, autoEndWhenAllAnswered: false, turn: 'buzzer' } });
  const link = await createRoom(host);
  const phones: Page[] = [];
  for (const name of NAMES) phones.push(await joinPhone(context, link, name));
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await phones[0].getByRole('button', { name: /BUZZ/ }).click();
  await expect(host.locator('.buzzer-host')).toContainText(NAMES[0]);
  await expectFits(host, ['1280x720', '1280x720P', '1536x730', '1920x1080'], 'floor');
});

test('the bars of a result under a two-line question stay above the buttons of a team game', async ({ context }) => {
  test.slow();
  const asked = [question(TWO_LINES, { options: WORDY }), question(TWO_LINES + ' ', { kind: 'MULTI', options: WORDY, correctOptionIndex: 0, correctOptionIndexes: [0, 1] })];
  const host = await openSetup(context, asked, { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of NAMES.entries()) await joinPhone(context, link, name, { team: index % 2 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.summary-actions')).toBeVisible();
  await expectFits(host, ['1024x600', '1280x610', '1280x720'], 'result');
  await host.locator('.summary-actions .button-primary').click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.host-multi-list')).toBeVisible();
  await expectFits(host, ['1280x720', '1536x730'], 'result of several correct answers');
});

const TEN = [...NAMES, 'Wujek Zdzisiek', 'Babcia Halinka'];

test('a melody question keeps ten names and both clip buttons on 720p screens with the browser bars', async ({ context }) => {
  await stubYouTube(context);
  const clip = { options: ['Życie to są chwile – Akcent', 'Bierz co chcesz – Shazza', 'Niewiara – Piękni i Młodzi', 'Przez twe oczy zielone – Akcent'], audioSourceType: 'youtube', youtubeVideoId: 'VayA4nwhpWs', youtubeMode: 'audio' };
  const host = await openSetup(context, [question('Jaka to melodia?', clip)], { rules: { getReady: false, turn: 'buzzer' } });
  const link = await createRoom(host);
  for (const name of TEN) await joinPhone(context, link, name);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.media-clip-actions button').first()).toBeVisible();
  await expectFits(host, ['1280x610P', '1280x610', '1024x600', '1280x720P', '1366x650P'], 'question');
});

/** Answers in the bars that end in "…". */
const cutLabels = (host: Page) => host.locator('.distribution-row > span').evaluateAll((labels) => labels.filter((label) => label.scrollHeight - label.clientHeight > 3).length);

test('no answer of a result is cut while ten play, from a 1024x600 window to a television', async ({ context }) => {
  test.slow();
  const cousins = ['krakowianin, fan krakowskiej drużyny', 'Krakowianin, fan Krakowskiej drużyny', 'Krakowianin, fan krakowskiej drużyny', 'krakowianin, fan Krakowskiej drużyny'];
  const scooters = ['Domorosły mistrz dań z kurczaka', 'Ranny ptaszek, który wstaje razem z kogutem', 'Miłośnik hulajnóg elektrycznych', 'Ktoś, kto pieje z zachwytu nad wszystkim'];
  const asked = [
    question('Nowe zasady pisowni od 2026 roku. Jak poprawnie dokończyć zdanie „Mój kuzyn to…”?', { options: cousins, correctOptionIndex: 2 }),
    question('„Kukiriniarz” to Młodzieżowe Słowo Roku 2026. Kto to taki?', { options: scooters, correctOptionIndex: 2 }),
  ];
  const host = await openSetup(context, asked, { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of TEN) await joinPhone(context, link, name);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const state of ['two-line question', 'answer longer than two lines']) {
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.summary-actions')).toBeVisible();
    for (const size of ['1920x1080', '1920x1080P', '1536x730', '1366x650', '1280x720', '1280x720P', '1280x610P', '1024x600']) {
      await resize(host, size);
      await expect.soft.poll(() => cutLabels(host), `cut answers, ${state} at ${size}`).toBe(0);
      await expect.soft.poll(() => pageOverflow(host), `${state} scrolls at ${size}`).toBeLessThanOrEqual(1);
    }
    await host.locator('.summary-actions .button-primary').click();
  }
});
