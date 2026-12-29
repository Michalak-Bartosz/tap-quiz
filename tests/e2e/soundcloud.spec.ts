import { expect, test } from '@playwright/test';
import { soundCloud, stubSoundCloud } from './helpers/soundcloud';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';
import { useEnglish } from './helpers/app';
import { clipSource, pasteLink } from './helpers/media';

const TRACK = 'https://soundcloud.com/some-artist/the-answer';

test('the editor takes a SoundCloud track and says why it refuses another link', async ({ page }) => {
  await useEnglish(page);
  await stubSoundCloud(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).first().click();
  await page.getByRole('button', { name: 'Add media' }).click();
  for (const [link, reason] of [
    ['https://soundcloud.com/some-artist', 'Paste the link of one track'],
    ['https://soundcloud.com/some-artist/gone', 'There is no such file or track.'],
    ['https://soundcloud.com/some-artist/closed', 'does not allow this track'],
  ]) {
    await pasteLink(page, link);
    await expect(page.getByText(reason)).toBeVisible();
    // Refused after the address or after SoundCloud was asked: either way the link is there to correct.
    await expect(page.getByRole('textbox', { name: 'Paste a link' })).toHaveValue(link);
  }
  await pasteLink(page, `${TRACK}?utm_source=clipboard&si=abc`);
  await expect(clipSource(page)).toContainText('SoundCloud');
  await expect(clipSource(page).getByRole('link')).toHaveAttribute('href', TRACK);
  // The widget loads only when the author asks to listen.
  await expect(page.locator('.clip-trimmer-embed iframe')).toHaveCount(0);
  await page.getByRole('button', { name: 'Listen and trim' }).click();
  await page.getByRole('button', { name: 'Play the fragment' }).click();
  await expect.poll(async () => (await soundCloud(page)).playing).toBe(true);
});

test('the Host plays a SoundCloud track under a cover, from its start to the end of the fragment', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const question = {
    id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20,
    audioSourceType: 'soundcloud', audioUrl: TRACK, audioStartSec: 40, audioDurationSec: 2,
  };
  await seedQuiz(context, [question], { title: 'Cloud quiz', rules: null });
  await stubSoundCloud(context);
  const page = await openQuiz(context, 'Cloud quiz');
  const link = await createRoom(page);
  await joinPhone(context, link, 'Ola');
  await page.bringToFront();
  await page.getByRole('button', { name: /Start game/ }).click();
  const player = page.locator('.youtube-player');
  await expect(player.locator('.youtube-audio-cover')).toBeVisible();
  await expect.poll(async () => (await soundCloud(page)).playing).toBe(true);
  expect((await soundCloud(page)).seeks).toContain(40);
  // SoundCloud has neither speeds nor captions, and the fragment stays where the cinema would be.
  await expect(page.locator('.youtube-controls-volume')).toHaveCount(1);
  await expect(page.locator('.youtube-controls-speed, .youtube-controls-cc')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show the player' })).toBeVisible();
  await expect(page.locator('.host-question-body')).not.toHaveClass(/is-cinema/);
  await expect(page.locator('.youtube-controls')).toHaveClass(/is-ended/);
  await expect(page.locator('.youtube-controls')).not.toHaveClass(/is-playing/);
  expect((await soundCloud(page)).playing).toBe(false);
  await context.close();
});

test('a SoundCloud track that is gone says so and does not hold the question', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const question = {
    id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20,
    audioSourceType: 'soundcloud', audioUrl: 'https://soundcloud.com/some-artist/gone', audioStartSec: 0,
  };
  await seedQuiz(context, [question], { title: 'Cloud quiz', rules: null });
  await stubSoundCloud(context);
  const page = await openQuiz(context, 'Cloud quiz');
  const link = await createRoom(page);
  await joinPhone(context, link, 'Ola');
  await page.bringToFront();
  await page.getByRole('button', { name: /Start game/ }).click();
  await expect(page.getByText('The SoundCloud track could not be loaded')).toBeVisible();
  await expect(page.locator('.answer-board')).toBeVisible();
  await context.close();
});

test('a link SoundCloud does not answer about is not called a wrong link', async ({ page }) => {
  await useEnglish(page);
  await page.route('https://soundcloud.com/oembed**', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).first().click();
  await page.getByRole('button', { name: 'Add media' }).click();
  await pasteLink(page, TRACK);
  await expect(page.getByText('SoundCloud did not answer')).toBeVisible();
  await expect(clipSource(page)).toHaveCount(0);
});

test('a short link in an assistant’s reply is checked and becomes the track behind it', async ({ page }) => {
  await useEnglish(page);
  await stubSoundCloud(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByRole('tab', { name: '2. Paste the answer' }).click();
  await page.getByLabel('Paste the assistant’s reply').fill(JSON.stringify({ title: 'Short links', questions: [
    { id: 'q1', text: 'Name the song', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'url', audioUrl: 'https://on.soundcloud.com/AbC123' },
  ] }));
  await expect(page.getByText('All links work (1).')).toBeVisible();
  await page.getByRole('button', { name: 'Use in the editor' }).click();
  await expect(clipSource(page)).toContainText('SoundCloud');
  await expect(clipSource(page).getByRole('link')).toHaveAttribute('href', 'https://api.soundcloud.com/tracks/123');
});
