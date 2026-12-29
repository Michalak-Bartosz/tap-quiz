import { expect, test } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes, pictureQuestions, startFitGame } from './helpers/host-fit';
import { png } from './helpers/media';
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
