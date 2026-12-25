import { expect, test, type BrowserContext } from '@playwright/test';
import { stubYouTube, youtube } from './helpers/youtube';
import { createRoom, joinPhone, openQuiz, seedQuiz } from './helpers/room';

// YouTube gives some sessions only the first minute of a video and then reports error 5.
const clip = { id: 'a', text: 'Which song?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 120, audioSourceType: 'youtube', youtubeVideoId: 'aqz-KE-bpKQ', audioStartSec: 90, audioDurationSec: 30 };

async function startClip(context: BrowserContext, stub: Parameters<typeof stubYouTube>[1], question: object = clip) {
  await seedQuiz(context, [question], { title: 'Clip quiz', rules: null });
  await stubYouTube(context, stub);
  const host = await openQuiz(context, 'Clip quiz');
  const link = await createRoom(host);
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  return host;
}

test('a clip YouTube cuts starts again in a session of its own and plays without a word', async ({ context }) => {
  const host = await startClip(context, { cut: 1, currentTime: 90 });
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await expect(host.locator('.media-error')).toHaveCount(0);
  expect((await youtube(host).read()).embeds).toEqual([{ start: 90, credentialless: false }, { start: 90, credentialless: true }]);
});

test('a clip cut while it plays goes on from where it stopped', async ({ context }) => {
  const host = await startClip(context, { currentTime: 65 }, { ...clip, audioStartSec: 40 });
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  // The player learns the position a few times a second.
  await host.waitForTimeout(500);
  await youtube(host).cut();
  await expect.poll(async () => (await youtube(host).read()).embeds.map((embed) => embed.start)).toEqual([40, 65]);
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
});

test('when every session is cut, the Host can play a part from the first minute instead', async ({ context }) => {
  const host = await startClip(context, { cut: 3, currentTime: 28 });
  await expect(host.locator('.media-error')).toHaveText('YouTube gives this browser only the first minute of the video.');
  await expect(host.getByRole('button', { name: 'Try again' })).toBeVisible();
  await host.getByRole('button', { name: 'Play a part from the first minute' }).click();
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  // The same 30 seconds, ending where YouTube still sends the video.
  expect((await youtube(host).read()).embeds.at(-1)?.start).toBe(28);
});

test('a cut after the clip is over leaves it finished, without an error', async ({ context }) => {
  const host = await startClip(context, { currentTime: 40 }, { ...clip, audioStartSec: 20 });
  const controls = host.locator('.youtube-controls');
  await expect(controls).toHaveClass(/is-playing/);
  await youtube(host).end();
  await expect(controls).toHaveClass(/is-ended/);
  await youtube(host).cut();
  await expect.poll(async () => (await youtube(host).read()).created).toBe(2);
  await expect(controls).toHaveClass(/is-ended/);
  await expect(host.locator('.media-error')).toHaveCount(0);
  await host.waitForTimeout(900);
  await host.keyboard.press('r');
  await expect(controls).toHaveClass(/is-playing/);
});
