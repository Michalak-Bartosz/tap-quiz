import { expect, test, type BrowserContext } from '@playwright/test';
import { expectFitsAtEverySize, fitSizes } from './helpers/host-fit';
import { png, wav } from './helpers/media';
import { createRoom, openPhone, openSetup, question } from './helpers/room';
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
