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

// Every session that is cut costs about 20 s, so the way out is offered at the first one.
test('after the first cut the Host is told, and the word goes away once the next session plays', async ({ context }) => {
  const host = await startClip(context, { cut: 1, currentTime: 90, manual: true });
  const notice = host.locator('.youtube-cut-notice');
  await expect(notice.getByRole('status')).toHaveText('YouTube is cutting this clip short. Still trying…');
  await expect(notice.getByRole('button', { name: 'Play a part from the first minute' })).toBeVisible();
  await expect(host.locator('.youtube-cover-label')).toHaveCount(0);
  await youtube(host).start();
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await expect(notice).toHaveCount(0);
  expect((await youtube(host).read()).embeds).toHaveLength(2);
});

test('the part from the first minute is played at once, and no further session is tried', async ({ context }) => {
  const host = await startClip(context, { cut: 1, currentTime: 28, manual: true });
  await host.getByRole('button', { name: 'Play a part from the first minute' }).click();
  await expect.poll(async () => (await youtube(host).read()).embeds.map((embed) => embed.start)).toEqual([90, 90, 28]);
  await youtube(host).start();
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await expect(host.locator('.youtube-cut-notice')).toHaveCount(0);
  await host.waitForTimeout(500);
  expect((await youtube(host).read()).created).toBe(3);
});

test('a clip inside the first minute is tried again without a word', async ({ context }) => {
  const host = await startClip(context, { cut: 1, currentTime: 20, manual: true }, { ...clip, audioStartSec: 20 });
  await expect.poll(async () => (await youtube(host).read()).created).toBe(2);
  await expect(host.locator('.youtube-cover-label')).toBeVisible();
  await expect(host.locator('.youtube-cut-notice')).toHaveCount(0);
});

test('a clip the Host started by hand after a reload goes on playing when it is cut', async ({ context }) => {
  const host = await startClip(context, { currentTime: 65 }, { ...clip, audioStartSec: 40 });
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await host.getByRole('button', { name: 'Enable sound' }).click();
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await youtube(host).cut();
  await expect.poll(async () => (await youtube(host).read()).created).toBe(2);
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
});

// On the real YouTube a cut start reports neither playing nor buffering before the error.
test('a clip cut before it ever began, after the Host pressed for it, is started in the next session without another press', async ({ context }) => {
  const host = await startClip(context, { currentTime: 90, manual: true });
  await expect(host.locator('.youtube-player')).toBeVisible();
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await host.getByRole('button', { name: 'Enable sound' }).click();
  expect((await youtube(host).read()).playRequests).toBe(1);
  await youtube(host).cut();
  await expect.poll(async () => (await youtube(host).read()).created).toBe(2);
  await expect.poll(async () => (await youtube(host).read()).playRequests).toBeGreaterThan(1);
  await youtube(host).start();
  await expect(host.locator('.youtube-controls')).toHaveClass(/is-playing/);
  await expect(host.locator('.youtube-cut-notice')).toHaveCount(0);
});
