import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, pictureQuestions, startFitGame } from './helpers/host-fit';
import { png, wav } from './helpers/media';
import { createRoom, openPhone, openSetup, question } from './helpers/room';
import { stubYouTube } from './helpers/youtube';

const NAMES = ['Aleksandra', 'Bartłomiej', 'Cecylia', 'Dominik', 'Eleonora', 'Franciszek', 'Grażyna', 'Henryk', 'Izabela', 'Joachim', 'Katarzyna', 'Leopold'];

// Regression: a question with a picture made the Host page scroll even though the answers had room: the picture's height reserve was ~20px short of the real page chrome, and four stacked tiles did not shrink with the window height.
// The game is played once and the window is resized at every question (the rules are CSS), instead of one game per size.
for (const sizes of [fitSizes('1280x720,1366x768', true), fitSizes('1920x1080,3840x2160')]) test(`a question with a picture and answers fits the Host screen without scrolling (${sizes.map((size) => `${size.width}x${size.height}`).join(', ')})`, async ({ browser }) => {
  test.setTimeout(60_000);
  const questions = pictureQuestions(true);
  const { host, close } = await startFitGame(browser, sizes[0], questions);
  for (let i = 0; i < questions.length; i++) {
    await expect(host.locator('.host-question-image')).toBeVisible();
    await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
    await expectFitsAtEverySize(host, sizes, questions[i], 'question');
    if (i === questions.length - 1) break;
    await host.getByRole('button', { name: /End question/ }).click();
    await host.getByRole('button', { name: /Next question/ }).click();
  }
  await close();
});

// The names stood under the answers, so from six Players on a 720p screen they went behind the pinned footer.
for (const [count, lives] of [[6, 3], [12, 0]]) test(`a picture question keeps ${count} Players${lives ? ' with lives' : ''} on the Host screen`, async ({ context }) => {
  const picture = question('Which of these famous landmarks is shown in this photograph?', { options: ['The Eiffel Tower', 'The Colosseum', 'The Opera House', 'Big Ben'], imageUrl: png(600, 400) });
  const host = await openSetup(context, [picture], { rules: { getReady: false, lives } });
  const link = await createRoom(host);
  for (const name of NAMES.slice(0, count)) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(count);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(count);
  await expectFitsAtEverySize(host, fitSizes('1280x720,1366x768,1920x1080'), { id: 'picture' }, `question with ${count} Players`);
});

// The sound-only player kept its full height beside a picture, so at 720p the last answer and the names went behind the footer.
test('a picture with a sound-only clip fits the Host screen at 720p', async ({ context }) => {
  const both = question('Which film is this tune from?', { imageUrl: png(600, 400), audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', youtubeMode: 'audio', audioStartSec: 10, audioDurationSec: 20 });
  await stubYouTube(context, {});
  const host = await openSetup(context, [both], { rules: { getReady: false } });
  const link = await createRoom(host);
  await openPhone(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.youtube-player.is-mode-audio')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1280x720,1366x768,1920x1080'), { id: 'picture and sound' }, 'question');
});

// Beside a picture on a short screen with many names, the sound strip is about 100px tall: its art stood taller than that.
test('the short sound strip shows its note and wave whole, above the controls', async ({ context }) => {
  const both = question('Which film is this tune from?', { imageUrl: png(600, 400), audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', youtubeMode: 'audio', audioStartSec: 10, audioDurationSec: 20 });
  await stubYouTube(context, { currentTime: 11 });
  const host = await openSetup(context, [both], { rules: { getReady: false } });
  const link = await createRoom(host);
  for (const name of NAMES) await openPhone(context, link, name);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('button', { name: /Start game/ }).click();
  const strip = host.locator('.youtube-player.is-mode-audio');
  await expect(strip.locator('.youtube-note')).toBeVisible();
  await expect.poll(() => strip.evaluate((player) => {
    const top = player.getBoundingClientRect().top;
    const controls = player.querySelector('.youtube-controls-button')!.getBoundingClientRect().top;
    return [...player.querySelectorAll('.youtube-cover > *')].map((art) => art.getBoundingClientRect())
      .every((box) => box.top >= top && box.bottom <= controls);
  })).toBe(true);
});

const LONG_NAMES = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Katarzyna Nowakowska', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Krzysztof Wozniakows', 'WWWWWWWWWWWWWWWWWWWW', 'Ola'];
const VIDEO = `data:video/webm;base64,${readFileSync('tests/e2e/assets/red-clip.webm').toString('base64')}`;
const MID = { text: 'Which of these buildings was the first one to be completed in history?', options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney', 'Big Ben in London, England'] };

/** A started game on one question, with a phone for every name. */
async function playOne(context: BrowserContext, asked: unknown, names: string[]) {
  await stubYouTube(context, {});
  const host = await openSetup(context, [asked], { rules: { getReady: false, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of names) await openPhone(context, link, name);
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.bringToFront();
  await expect(host.locator('.host-question-answers .answer-option').first()).toBeVisible();
  return host;
}

// The row of buttons under a clip was not counted, and long names were counted three to a row where two fit: the last answer
// and the names went under the pinned footer.
const WITH_MEDIA = {
  'a YouTube clip': { audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', autoCinema: false },
  'an uploaded film': { audioSourceType: 'upload', audioUrl: VIDEO, autoCinema: false },
  'a wide picture': { imageUrl: png(1280, 720) },
};
for (const [name, media] of Object.entries(WITH_MEDIA)) test(`a question with ${name} and long names fits the Host screen`, async ({ context }) => {
  test.setTimeout(90_000);
  const host = await playOne(context, question('What can you see?', media), LONG_NAMES);
  await expectFitsAtEverySize(host, fitSizes('1280x720,1366x768,1920x1080'), { id: name }, 'question');
});

// Under the picture stand the sound player and its row of buttons: with many long names both were counted a few pixels short,
// and on a short screen the two shrank to thumbnails. There they stand side by side.
const WITH_SOUND = {
  'a YouTube sound': { audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', youtubeMode: 'audio', audioStartSec: 10, audioDurationSec: 20 },
  'an uploaded sound': { audioSourceType: 'base64', audioUrl: `data:audio/wav;base64,${wav(20).toString('base64')}`, audioDurationSec: 20 },
};
for (const [name, sound] of Object.entries(WITH_SOUND)) test(`a picture with ${name} and long names fits the Host screen`, async ({ context }) => {
  test.setTimeout(90_000);
  const host = await playOne(context, question('What can you see?', { ...sound, imageUrl: png(600, 400) }), LONG_NAMES);
  await expectFitsAtEverySize(host, fitSizes('1024x600,1280x720,1366x768,1920x1080', true), { id: name }, 'question');
  for (const [width, height] of [[1024, 600], [1280, 720]]) {
    await host.setViewportSize({ width, height });
    await expect.poll(async () => (await host.locator('.image-stage').boundingBox())!.height, { message: `picture ${width}x${height}` }).toBeGreaterThanOrEqual(110);
  }
});

// The column beside a big picture is narrow: a question of two lines took five and pushed the card past a short window.
test('a mid-length question beside a picture fits 720p and 1024x768', async ({ context }) => {
  const host = await playOne(context, question(MID.text, { options: MID.options, imageUrl: png(2000, 700) }), LONG_NAMES.slice(0, 6));
  await expectFitsAtEverySize(host, fitSizes('1280x720,1024x768'), { id: 'mid' }, 'question');
});

test('a long question beside a picture fits a television and a tall laptop', async ({ context }) => {
  const text = 'Which of the famous buildings seen in this photograph, taken at sunset from across the river, was the very first one to be completed, and in which city does it still stand today?';
  const options = ['The Eiffel Tower in Paris, the capital of France', 'The Colosseum in Rome, an ancient amphitheatre', 'The Opera House in Sydney, above the harbour', 'The clock tower of Big Ben in London, England'];
  const host = await playOne(context, question(text, { options, imageUrl: png(900, 900) }), ['Ola']);
  await expectFitsAtEverySize(host, fitSizes('1440x900,1920x1080,2560x1440,3840x2160', true), { id: 'long' }, 'question');
  // The result of one Player under the same question: it takes two columns too.
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.stage-scores')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1280x720,1920x1080', true), { id: 'long' }, 'result');
});

test('a result without a picture fits a 1024x600 window', async ({ context }) => {
  const host = await playOne(context, question(MID.text, { options: MID.options }), ['Ola']);
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.stage-scores')).toBeVisible();
  await expectFitsAtEverySize(host, fitSizes('1024x600'), { id: 'result' }, 'result');
});

// Stacked, each got half of what was already little: 33px of a video in a narrow window.
test('a picture and a video of one question never shrink to thumbnails', async ({ context }) => {
  const both = question('What can you see?', { imageUrl: png(800, 600), audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', autoCinema: false });
  const host = await playOne(context, both, ['Ola']);
  for (const [width, height] of [[960, 700], [1024, 600], [1280, 720]]) {
    await host.setViewportSize({ width, height });
    for (const part of ['.image-stage', '.youtube-player']) {
      await expect.poll(async () => (await host.locator(part).boundingBox())!.height, { message: `${part} ${width}x${height}` }).toBeGreaterThanOrEqual(110);
    }
  }
});

// A Room that reached its player limit kept saying so above every question: the line pushed the screen under the fold.
test('a full Room says so in the lobby only, and its question and result fit the Host screen', async ({ context }) => {
  test.setTimeout(90_000);
  const picture = question('What can you see?', { imageUrl: png(600, 400) });
  const host = await openSetup(context, [picture], { rules: { getReady: false, maxPlayers: 10, autoEndWhenAllAnswered: false } });
  const link = await createRoom(host);
  for (const name of NAMES.slice(0, 10)) await openPhone(context, link, name);
  const note = host.getByText('Player limit reached (10)');
  await expect(note).toBeVisible();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.bringToFront();
  await expect(host.locator('.active-player-list > li')).toHaveCount(10);
  await expect(note).toHaveCount(0);
  await expectFitsAtEverySize(host, fitSizes('1280x720,1366x768,1920x1080'), { id: 'full room' }, 'question');
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.stage-scores')).toBeVisible();
  await expect(note).toHaveCount(0);
  await expectFitsAtEverySize(host, fitSizes('1280x720,1366x768,1920x1080'), { id: 'full room' }, 'result');
});
