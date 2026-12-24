import { expect, test, type Page } from '@playwright/test';
import { GREEN_PICTURE } from './fixtures';
import { TALL_PHONE, createRoom, joinPhone, openSetup, question } from './helpers/room';
import { wav } from './helpers/media';
import { stubYouTube } from './helpers/youtube';

/** Puts a file where the editor keeps uploads. */
const storeUpload = (page: Page, id: string, base64: string) => page.evaluate(([key, data]) => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('tapquiz_media_db_v1', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('media', { keyPath: 'id' });
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const transaction = open.result.transaction('media', 'readwrite');
    transaction.objectStore('media').put({ id: key, mimeType: 'audio/wav', data: Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)).buffer });
    transaction.oncomplete = () => { open.result.close(); resolve(); };
  };
}), [id, base64]);

async function startGame(host: Page, brokenClip = false) {
  const link = await createRoom(host);
  const ann = await joinPhone(host.context(), link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  // A clip that fails the preload holds the start until the Host says to go on anyway.
  if (brokenClip) await host.getByRole('button', { name: 'Continue despite media error' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  return ann;
}

test('an uploaded clip plays on the Host and answers to the keyboard', async ({ context }) => {
  const host = await openSetup(context, [question('Hear this', { audioSourceType: 'upload', uploadedMediaId: 'clip-1' })]);
  await storeUpload(host, 'clip-1', wav(40).toString('base64'));
  await startGame(host);
  const audio = host.locator('.host-media-player audio');
  const state = () => audio.evaluate((element: HTMLAudioElement) => ({ paused: element.paused, muted: element.muted, time: element.currentTime }));
  await expect.poll(async () => (await state()).paused).toBe(false);
  await host.getByText('Time left').click();

  await host.keyboard.press('Space');
  await expect.poll(async () => (await state()).paused).toBe(true);
  await host.keyboard.press('m');
  await expect.poll(async () => (await state()).muted).toBe(true);
  await host.keyboard.press('m');
  await expect.poll(async () => (await state()).muted).toBe(false);
  const before = (await state()).time;
  await host.keyboard.press('ArrowRight');
  await expect.poll(async () => (await state()).time).toBeCloseTo(before + 5, 0);
  await host.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await state()).time).toBeCloseTo(before, 0);
  // Seeking a paused clip leaves it paused.
  expect((await state()).paused).toBe(true);
  await host.keyboard.press('r');
  await expect.poll(state).toMatchObject({ paused: false });
  expect((await state()).time).toBeLessThan(before + 3);
  // Seeking past the end finishes the clip like playing it out; the Host can hear it again.
  for (let step = 0; step < 9; step += 1) await host.keyboard.press('ArrowRight');
  await expect(host.getByText('Clip finished')).toBeVisible();
  // A click that lands just after the end is ignored on purpose, so try until the clip runs.
  await expect(async () => {
    await host.getByRole('button', { name: 'Replay clip' }).click();
    expect((await state()).paused).toBe(false);
  }).toPass();
});

test('after clicks on Start and the cinema switch Space still pauses the clip and keeps the view', async ({ context }) => {
  await stubYouTube(context);
  const host = await openSetup(context, [question('Watch this', { audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 })]);
  await startGame(host);
  const controls = host.locator('.youtube-controls');
  const toggle = host.locator('.cinema-toggle');
  await expect(controls).toHaveClass(/is-playing/);
  // A film starts on the stage by itself.
  for (const cinema of [null, 'false', 'true']) {
    if (cinema) await toggle.click();
    const view = cinema ?? 'true';
    await host.keyboard.press('Space');
    await expect(controls).not.toHaveClass(/is-playing/);
    // The focus must not jump to a button that would then take the next Space.
    await host.waitForTimeout(200);
    await expect(host.locator('main :focus')).toHaveCount(0);
    await host.keyboard.press('Space');
    await expect(controls).toHaveClass(/is-playing/);
    await expect(toggle).toHaveAttribute('aria-pressed', view);
  }
  // From the keyboard the switch is still an ordinary button.
  await toggle.focus();
  await host.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('a video clip starts and stops at its cut points, and a broken one says so', async ({ context }) => {
  await context.route('https://media.example/gone.mp4', (route) => route.fulfill({ status: 404, body: 'gone' }));
  const host = await openSetup(context, [
    // Sound in a file named like a video: the Host uses its <video> player for it.
    question('Watch this', { audioSourceType: 'upload', uploadedMediaId: 'clip-1', uploadedMediaName: 'cut.mp4', audioStartSec: 10, audioEndSec: 12, autoCinema: false }),
    question('Broken video', { audioSourceType: 'url', audioUrl: 'https://media.example/gone.mp4', autoCinema: false }),
  ]);
  await storeUpload(host, 'clip-1', wav(30).toString('base64'));
  const link = await createRoom(host);
  const ann = await joinPhone(host.context(), link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: 'Continue despite media error' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  const video = host.locator('.host-media-player video');
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThanOrEqual(10);
  await expect(host.getByText('Clip finished')).toBeVisible();
  expect(await video.evaluate((element: HTMLVideoElement) => ({ paused: element.paused, near: Math.abs(element.currentTime - 12) < 1 }))).toEqual({ paused: true, near: true });
  await ann.locator('.answer-option').first().click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.host-media-player')).toContainText('The audio/video file could not be loaded.');
});

test('a clip that cannot load says so and the question can still be answered', async ({ context }) => {
  await context.route('https://media.example/**', (route) => route.fulfill({ status: 404, body: 'gone' }));
  const host = await openSetup(context, [
    question('Broken link', { audioSourceType: 'url', audioUrl: 'https://media.example/gone.mp3' }),
    question('Deleted upload', { audioSourceType: 'upload', uploadedMediaId: 'nothing-here' }),
  ]);
  const ann = await startGame(host, true);
  const media = host.locator('.host-media-player');
  await expect(media).toContainText('could not be loaded');
  await expect(ann.locator('.answer-option').first()).toBeEnabled();
  await ann.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: 'Next question' }).click();
  await expect(media).toContainText(/missing|could not/i);
  await expect(ann.locator('.answer-option').first()).toBeEnabled();
});

test('two fingers zoom the picture, one drags it, and the button shows all of it again', async ({ context }) => {
  const host = await openSetup(context, [question('Look', { imageUrl: `data:image/png;base64,${GREEN_PICTURE.toString('base64')}` })]);
  await startGame(host);
  const stage = host.locator('.image-stage');
  const picture = stage.locator('img');
  const view = () => picture.evaluate((element: HTMLImageElement) => {
    const matrix = new DOMMatrix(element.style.transform);
    return { scale: matrix.a, x: matrix.e, y: matrix.f };
  });
  await expect(stage).toBeVisible();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const cdp = await context.newCDPSession(host);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: Array<[number, number]>) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

  await touch('touchStart', [cx - 20, cy], [cx + 20, cy]);
  for (const spread of [30, 45, 60]) await touch('touchMove', [cx - spread, cy], [cx + spread, cy]);
  await touch('touchEnd');
  await expect.poll(async () => (await view()).scale).toBeGreaterThan(2);
  const zoomed = await view();

  await touch('touchStart', [cx, cy]);
  for (const step of [15, 30, 45]) await touch('touchMove', [cx + step, cy + step]);
  await touch('touchEnd');
  await expect.poll(async () => (await view()).x).toBeGreaterThan(zoomed.x + 20);
  expect((await view()).scale).toBeCloseTo(zoomed.scale, 5);

  await stage.getByRole('button', { name: /zoom|whole/i }).click();
  await expect.poll(view).toEqual({ scale: 1, x: 0, y: 0 });
});
