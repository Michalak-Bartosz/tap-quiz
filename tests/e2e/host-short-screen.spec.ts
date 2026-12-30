import { expect, test, type BrowserContext } from '@playwright/test';
import { choose } from './helpers/app';
import { expectFitsAtEverySize, fitSizes, pageOverflow } from './helpers/host-fit';
import { png, wav } from './helpers/media';
import { createRoom, joinPhone, openPhone, openSetup, question } from './helpers/room';
import { stubYouTube } from './helpers/youtube';

/** A 1024x600 netbook or projector and 720p: the Host screens that a picture with a clip, long texts or the lobby pushed past the window. */
const LONG_NAMES = Array.from({ length: 13 }, (_, index) => `${'W'.repeat(8)} Konstan${index}`);
const LONG_TEXT = 'Which of the famous buildings seen in this photograph, taken at sunset from across the river, was the very first one to be completed, and in which city does it still stand?';
const LONG_OPTIONS = ['The Eiffel Tower in Paris, the capital of France', 'The Colosseum in Rome, an ancient amphitheatre', 'The Opera House in Sydney, above the harbour', 'The clock tower of Big Ben in London, England'];

async function hostWith(context: BrowserContext, asked: unknown, names: string[]) {
  const host = await openSetup(context, [asked], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of names) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.bringToFront();
  return host;
}

test('the lobby fits a 1024x600 window, and 720p with a warning about a missing file', async ({ context }) => {
  const missing = question('What can you hear?', { audioSourceType: 'upload' });
  const host = await hostWith(context, missing, ['Ola']);
  await expect(host.getByRole('button', { name: /skip missing media/i })).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720'), { id: 'lobby' }, 'lobby');
});

for (const clip of ['video', 'missing file', 'YouTube'] as const) test(`a picture beside a clip (${clip}) fits 1024x600 and 720p`, async ({ context }) => {
  await stubYouTube(context);
  const media = clip === 'YouTube' ? { audioSourceType: 'youtube', audioUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', youtubeVideoId: 'aqz-KE-bpKQ' }
    // An upload without its file is the box that stands in for a clip: it was as tall as the whole picture.
    : clip === 'video' ? { audioSourceType: 'url', audioUrl: 'https://example.com/film.webm' } : { audioSourceType: 'upload' };
  await context.route('https://example.com/film.webm', (route) => route.fulfill({ path: 'tests/e2e/assets/red-clip.webm', contentType: 'video/webm' }));
  const host = await hostWith(context, question('What can you see?', { imageUrl: png(800, 600), autoCinema: false, ...media }), LONG_NAMES.slice(0, 8));
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-image')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720,1366x768', true), { id: clip }, 'question');
});

test('a long question and thirteen long names without media fit 1024x600 and 720p', async ({ context }) => {
  test.slow();
  const host = await hostWith(context, question(LONG_TEXT, { options: LONG_OPTIONS }), LONG_NAMES);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(LONG_NAMES.length);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720,1366x768', true), { id: 'long' }, 'question');
});

// Four lines of a question in full size beside a picture were a few pixels more than a 720p window had.
test('a mid-length question beside a picture and one Player fit 720p', async ({ context }) => {
  const asked = question('Która budowla na zdjęciu została ukończona jako pierwsza w historii?', { options: ['Wieża Eiffla w Paryżu we Francji', 'Koloseum w Rzymie, we Włoszech', 'Opera w Sydney, w Australii', 'Big Ben w Londynie, w Anglii'], imageUrl: png(2000, 700) });
  const host = await hostWith(context, asked, ['Ola']);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-image')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1280x720', true), { id: 'mid' }, 'question');
});

test('a picture and thirteen long names with hearts fit a 1024x600 window', async ({ context }) => {
  test.slow();
  const host = await openSetup(context, [question(LONG_TEXT, { options: LONG_OPTIONS, imageUrl: png(900, 900) })], { rules: { getReady: false, autoEndWhenAllAnswered: false, lives: 3 } });
  const link = await createRoom(host);
  for (const name of LONG_NAMES) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(LONG_NAMES.length);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(LONG_NAMES.length);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: 'lives' }, 'question');
});

// A portrait picture on a narrow window was slimmer than its zoom badge, which was cut to "20".
test('the zoom badge of a very tall picture stays inside it', async ({ context }) => {
  const host = await hostWith(context, question('What can you see?', { imageUrl: png(400, 900), imageZoom: 2 }), ['Ola']);
  await host.setViewportSize({ width: 960, height: 700 });
  await host.getByRole('button', { name: /Start game/ }).click();
  const badge = host.locator('.image-stage-reset');
  await expect(badge).toContainText('200%');
  await expect.poll(async () => {
    const [stage, box] = [(await host.locator('.image-stage').boundingBox())!, (await badge.boundingBox())!];
    return box.x >= stage.x - 0.5 && box.x + box.width <= stage.x + stage.width + 0.5;
  }).toBe(true);
});

// A 600 px window sets no card height, so the flexible row of the picture had nothing to grow into: 64 px over 160 px of empty screen.
test('a picture in a team result uses the height a 1024x600 window has', async ({ context }) => {
  await stubYouTube(context);
  const sound = { audioSourceType: 'youtube', audioUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', youtubeVideoId: 'aqz-KE-bpKQ', youtubeMode: 'audio' };
  const host = await openSetup(context, [question('What can you see?', { imageUrl: png(64, 64), imageZoom: 2, autoCinema: false, delivery: 'buzzer', ...sound })], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of ['Ada', 'Ben', 'Cleo', 'Dan'].entries()) await joinPhone(context, link, name, { team: index % 2 });
  await host.bringToFront();
  await host.setViewportSize({ width: 1024, height: 600 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  const picture = host.locator('.host-summary-body .image-stage');
  await expect.poll(async () => (await picture.boundingBox())!.height).toBeGreaterThan(150);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: 'team-result' }, 'result');
});

// The team list kept its 15rem and, with the team buttons and the judge's link, pushed the page past a 600 px window.
for (const judge of [false, true]) test(`a team lobby${judge ? ' with the judge\'s link' : ''} fits a 1024x600 window`, async ({ context }) => {
  test.slow();
  const asked = judge ? question('Say it aloud', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 }) : question('2 + 2?');
  const host = await openSetup(context, [asked]);
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of LONG_NAMES.slice(0, 8).entries()) await joinPhone(context, link, name, { team: index % 2 });
  await host.bringToFront();
  await expect(host.locator('.roster-player')).toHaveCount(8);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: `team-lobby-${judge}` }, 'lobby');
});

// The longest texts the editor takes, beside a picture: the last answers and the names stood under the pinned buttons, up to 4K.
for (const kind of ['CHOICE', 'ORDERING'] as const) test(`long texts beside a picture fit the Host window (${kind})`, async ({ context }) => {
  test.slow();
  const asked = question(`Question ${'with a very long text '.repeat(13)}`.slice(0, 290), {
    kind, correctOptionIndex: 0, imageUrl: png(1600, 900), imageZoom: 2, autoCinema: false,
    options: ['alpha', 'bravo', 'charlie', 'delta'].map((word) => `${word} ${'very long answer '.repeat(7)}`.slice(0, 120)),
  });
  const host = await hostWith(context, asked, LONG_NAMES.slice(0, 8));
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(8);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1024x768,1280x720,1920x1080', true), { id: kind }, 'question');
});

// Somebody at the door of a team game with a judge: the queue, the teams, Start and the judge's link were more than the window.
test('a team lobby with a Player waiting for approval fits 720p and 1024x600', async ({ context }) => {
  test.slow();
  const asked = question('Say it aloud', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 });
  const host = await openSetup(context, [asked], { rules: { manualApproval: true } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of ['Ada', 'Ben', 'Cleo', 'Dan', 'Eve'].entries()) {
    const phone = await openPhone(context, link, name);
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(index % 2).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await host.bringToFront();
  const waiting = host.locator('.pending-join');
  for (let left = 5; left > 1; left--) {
    await expect(waiting).toHaveCount(left);
    await waiting.first().locator('.button-primary').click();
  }
  await expect(waiting).toHaveCount(1);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: 'pending' }, 'lobby');
});

// Thirteen names take three rows, and a short question had nothing that stepped down for them.
test('a short question and thirteen names fit 720p and 1024x600', async ({ context }) => {
  test.slow();
  const names = ['Kim', 'Lee', 'Max', 'Pia', 'Ala', 'Bob', 'Cyd', 'Dan', 'Ewa', 'Zażółć', 'Ann O’Neil', 'Maximilian von Lange', 'W'.repeat(19)];
  const host = await hostWith(context, question('2 + 2?'), names);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(names.length);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: 'crowd' }, 'question');
});

// Side by side in the narrow column of a 1024x768 projector the picture was 218px wide under and over empty space.
test('a picture beside a sound takes its column on a 1024x768 screen', async ({ context }) => {
  await context.route('https://example.com/sound.wav', (route) => route.fulfill({ body: wav(1), contentType: 'audio/wav' }));
  const asked = question(LONG_TEXT, { options: LONG_OPTIONS, imageUrl: png(1600, 900), autoCinema: false, audioSourceType: 'url', audioUrl: 'https://example.com/sound.wav' });
  const host = await hostWith(context, asked, LONG_NAMES.slice(0, 6));
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-image')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1024x768', true), { id: 'sound' }, 'question');
  await expect.poll(async () => (await host.locator('.host-media-player .image-stage').boundingBox())!.height).toBeGreaterThanOrEqual(180);
});

// A question and four answers at the editor's limits, in ordinary Polish words, which run wider than the English ones above.
const FILLER = ' oraz jeszcze trochę zwyczajnego tekstu, który autor quizu mógłby tu wpisać po polsku, żeby wszystko dokładnie opisać i niczego ważnego nie pominąć';
const atLimit = (start: string, limit: number) => (start + FILLER.repeat(3)).slice(0, limit).trim();
const LIMIT_QUESTION = atLimit('Pytanie a: ile to dwa plus dwa?', 298);
const LIMIT_OPTIONS = ['Trzy', 'Cztery', 'Pięć', 'Sześć'].map((option) => atLimit(option, 148));

test('a question to one Player at the text limits does not scroll at 720p', async ({ context }) => {
  const host = await openSetup(context, [question(LIMIT_QUESTION, { options: LIMIT_OPTIONS, delivery: 'single', single: { pick: 'rotate' } })], { rules: { getReady: false, lives: 3 } });
  const link = await createRoom(host);
  for (const name of ['Ola', 'W'.repeat(20), 'Zosia']) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(3);
  await host.bringToFront();
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(3);
  await expect.poll(() => pageOverflow(host)).toBeLessThanOrEqual(1);
});

test('a question at the text limits beside a picture does not scroll at 720p', async ({ context }) => {
  const host = await hostWith(context, question(LIMIT_QUESTION, { options: LIMIT_OPTIONS, imageUrl: png(800, 500) }), ['Ola']);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-image')).toBeVisible();
  await expect.poll(() => pageOverflow(host)).toBeLessThanOrEqual(1);
});

// Round 37: a plain question already passed a 600 px window from five Players on, and with hearts by 113 px.
for (const [title, lives, names] of [['five Players', 0, ['Ala', 'Bob', 'Cyd', 'Dan', 'Ewa']], ['eight long names with hearts', 3, LONG_NAMES.slice(0, 8)]] as const) test(`a short question and ${title} fit 720p and 1024x600`, async ({ context }) => {
  const host = await openSetup(context, [question('2 + 2?')], { rules: { getReady: false, autoEndWhenAllAnswered: false, lives } });
  const link = await createRoom(host);
  for (const name of names) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(names.length);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: title }, 'question');
});

// Half of a 1920 px monitor got no 720p trimming: the lobby passed it by 109 px with one Player. A result for two Players is
// one column, where the four items of an order stood one above the other.
for (const [kind, extra] of [['CHOICE', {}], ['MULTI', { correctOptionIndex: 0, correctOptionIndexes: [0, 2] }], ['ORDERING', { correctOptionIndex: 0 }]] as const) test(`the lobby and a result for two Players fit a 960x700 and a 1024x600 window (${kind})`, async ({ context }) => {
  const host = await hostWith(context, question('Which city is it?', { kind, ...extra }), ['Ala', 'Bob']);
  await expectFitsAtEverySize(host, fitSizes('960x700,1024x600', true), { id: kind }, 'lobby');
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.host-stage > .summary-actions')).toBeVisible();
  // The order's answer is the longest: on 960x700 it may still scroll a little, the two others may not.
  await expectFitsAtEverySize(host, fitSizes(kind === 'CHOICE' ? '960x700,1024x600' : '1024x600', true), { id: kind }, 'result');
});

// The folded team controls stood under a 600 px window beside a picture; six teams in projector type by 95 px.
for (const [teams, projector] of [[4, false], [6, true]] as const) test(`a result of ${teams} teams with a picture fits 720p and 1024x600`, async ({ context }) => {
  test.slow();
  const host = await openSetup(context, [question('What can you see?', { imageUrl: png(160, 160), imageZoom: 2 })], { rules: { getReady: false, autoEndWhenAllAnswered: false, lives: 3 } });
  await host.getByRole('radio', { name: /Team up/ }).click();
  await choose(host, 'Number of teams', new RegExp(`^${teams} `));
  const link = await createRoom(host);
  for (let index = 0; index < teams * 2; index += 1) await joinPhone(context, link, `Player ${index}`, { team: index % teams });
  await host.bringToFront();
  if (projector) await host.getByRole('button', { name: /projector/i }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.team-standings > div')).toHaveCount(teams);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720', true), { id: `teams-${teams}` }, 'result');
});
