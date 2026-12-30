import { expect, test, type Locator, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { stubYouTube, youtube } from './helpers/youtube';
import { clipFile, clipSource, pasteLink, removeClip, uprightVideo, wav } from './helpers/media';

/** A picture drawn by the browser, big enough to survive re-encoding checks. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');

type Carried = { files?: Array<{ name: string; type: string; body: Buffer }>; data?: Record<string, string> };

/** A drop or a paste as the browser hands it over; returns whether the page took it instead of the browser. */
async function hand(page: Page, event: 'drop' | 'paste', selector: string, { files = [], data = {} }: Carried): Promise<boolean> {
  return page.locator(selector).first().evaluate((target, carried) => {
    const transfer = new DataTransfer();
    for (const file of carried.files) transfer.items.add(new File([Uint8Array.from(atob(file.body), (c) => c.charCodeAt(0))], file.name, { type: file.type }));
    for (const [type, value] of Object.entries(carried.data)) transfer.setData(type, value);
    const made = carried.event === 'drop'
      ? new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
      : new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true });
    target.dispatchEvent(made);
    return made.defaultPrevented;
  }, { event, data, files: files.map((file) => ({ name: file.name, type: file.type, body: file.body.toString('base64') })) });
}

const picture = { name: 'a.png', type: 'image/png', body: PNG };
const song = { name: 'song.wav', type: 'audio/wav', body: wav(4, 16) };
const prompt = '.question-editor textarea';
const preview = (page: Page) => page.getByRole('img', { name: 'Question image preview' });
const toast = (page: Page, text: string | RegExp) => page.getByText(text);

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.locator(prompt)).toBeVisible();
});

test('files dropped anywhere on the editor go to the open question, and Undo takes them back', async ({ page }) => {
  expect(await hand(page, 'drop', prompt, { files: [picture, song] })).toBe(true);
  await expect(preview(page)).toHaveAttribute('src', /^data:image\//);
  await expect(clipSource(page)).toContainText('song.wav');
  // On the picture that is already there, and on the clip's card.
  const before = await preview(page).getAttribute('src');
  const other = await page.evaluate(() => Object.assign(document.createElement('canvas'), { width: 30, height: 20 }).toDataURL('image/png').split(',')[1]!);
  expect(await hand(page, 'drop', '.editor-image-preview', { files: [{ name: 'b.png', type: 'image/png', body: Buffer.from(other, 'base64') }] })).toBe(true);
  await expect(preview(page)).not.toHaveAttribute('src', before!);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(preview(page)).toHaveAttribute('src', before!);
  expect(await hand(page, 'drop', '.studio-footer', { files: [{ name: 'a.pdf', type: 'application/pdf', body: PNG }] })).toBe(true);
  await expect(toast(page, 'Only pictures, audio and video can be added.')).toBeVisible();
});

test('a screenshot pasted while typing becomes the picture; pasted text stays in the field', async ({ page }) => {
  expect(await hand(page, 'paste', prompt, { data: { 'text/plain': 'https://youtu.be/dQw4w9WgXcQ' } })).toBe(false);
  expect(await hand(page, 'paste', prompt, { files: [picture], data: { 'text/plain': 'cell text' } })).toBe(false);
  await expect(preview(page)).toHaveCount(0);
  expect(await hand(page, 'paste', prompt, { files: [picture] })).toBe(true);
  await expect(preview(page)).toBeVisible();
});

test('without a question open, a drop is refused with a word about it', async ({ page }) => {
  await page.locator('.sidebar-details').click();
  expect(await hand(page, 'drop', '.studio-main', { files: [picture] })).toBe(true);
  await expect(toast(page, 'Open a question in the base language to add media to it.')).toBeVisible();
});

test('a pasted YouTube link with a moment sets the clip and where it starts', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  await hand(page, 'paste', 'body', { data: { 'text/plain': 'https://youtu.be/dQw4w9WgXcQ?t=95' } });
  await expect(clipSource(page)).toContainText('youtu.be/dQw4w9WgXcQ');
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('1:35');
});

test('a YouTube clip whose thumbnail does not load keeps the button that opens its trimmer', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await hand(page, 'paste', 'body', { data: { 'text/plain': 'https://youtu.be/dQw4w9WgXcQ' } });
  const button = page.locator('.clip-trimmer-open');
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!;
  const label = (await button.locator('span').boundingBox())!;
  expect(label.y).toBeGreaterThanOrEqual(box.y);
  expect(label.y + label.height).toBeLessThanOrEqual(box.y + box.height);
});

test('a link to a web page says it is neither a picture nor a recording', async ({ page }) => {
  await page.route('https://pages.example.test/**', (route) => route.fulfill({ body: '<p>page</p>', contentType: 'text/html' }));
  await hand(page, 'drop', '.studio-main', { data: { 'text/uri-list': 'https://pages.example.test/song' } });
  await expect(toast(page, 'This link does not lead to a picture or a recording.')).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
});

test('a linked picture is copied into the quiz when its site allows it, and stays a link when not', async ({ page }) => {
  await page.route('https://open.example.test/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  // The picture shows, but the site does not let a script read it.
  await page.route('https://closed.example.test/**', (route) => route.request().resourceType() === 'fetch' ? route.abort() : route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.getByRole('button', { name: 'Add media' }).click();
  const quick = page.getByLabel('Paste a link');
  await quick.fill('https://open.example.test/a.png');
  await quick.press('Enter');
  await expect(preview(page)).toHaveAttribute('src', /^data:image\/png/);
  // One step: Undo takes the whole picture back, not only its copy.
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(preview(page)).toHaveCount(0);
  await quick.fill('https://open.example.test/a.png');
  await quick.press('Enter');
  await expect(preview(page)).toHaveAttribute('src', /^data:image\/png/);
  await page.getByRole('button', { name: 'Remove image' }).click();
  await page.getByRole('button', { name: 'Or use a link' }).click();
  const field = page.getByLabel('Image URL or data URL');
  await field.fill('https://closed.example.test/a.png');
  await field.blur();
  await expect(page.getByText(/The picture stays a link/)).toBeVisible();
  await expect(preview(page)).toHaveAttribute('src', 'https://closed.example.test/a.png');
});

/** Pulls a handle of the fragment slider, or the fragment itself, sideways by so many seconds. */
async function pull(page: Page, what: Locator, seconds: number, duration: number) {
  await what.scrollIntoViewIfNeeded();
  const rail = (await page.locator('.clip-slider-rail').boundingBox())!;
  const box = (await what.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (seconds / duration) * rail.width, y, { steps: 5 });
  await page.mouse.up();
}

test('the fragment of a recording is set with the two handles of its slider', async ({ page }) => {
  await page.getByRole('button', { name: 'Add media' }).click();
  await clipFile(page).setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wav(4, 16) });
  const player = page.locator('audio.media-preview-player');
  const at = () => player.evaluate((audio: HTMLAudioElement) => ({ paused: audio.paused, time: audio.currentTime }));
  const startHandle = page.getByRole('slider', { name: 'Fragment start' });
  const endHandle = page.getByRole('slider', { name: 'Fragment end' });
  const start = page.getByLabel('Start', { exact: true });
  const end = page.getByLabel('End', { exact: true });
  await expect(endHandle).toHaveAttribute('aria-valuenow', '4');

  await pull(page, startHandle, 1, 4);
  await expect(start).toHaveValue('1');
  // A clip with no end keeps running to the end of the recording.
  await expect(end).toHaveValue('');
  await pull(page, endHandle, -2, 4);
  await expect(end).toHaveValue('2');
  // The player stands where the handle was let go, to check it by eye and ear.
  expect(await at()).toEqual({ paused: true, time: 2 });

  // Between the handles the fragment moves whole.
  await pull(page, page.locator('.clip-slider-range'), 1, 4);
  await expect(start).toHaveValue('2');
  await expect(end).toHaveValue('3');
  await expect(page.locator('.clip-slider-scale strong')).toHaveText('0:02–0:03 · 1 s');
  // A tap beside it brings it there.
  const rail = (await page.locator('.clip-slider-rail').boundingBox())!;
  await page.mouse.click(rail.x + rail.width / 8, rail.y + rail.height / 2);
  await expect(start).toHaveValue('0.5');
  await expect(end).toHaveValue('1.5');

  await endHandle.press('ArrowRight');
  await expect(end).toHaveValue('2.5');
  await endHandle.press('Shift+ArrowLeft');
  await expect(end).toHaveValue('2.4');
  // A handle never passes the other one.
  await startHandle.press('End');
  await expect(start).toHaveValue('1.9');
  await startHandle.press('Home');
  await expect(start).toHaveValue('0');

  await endHandle.press('Home');
  await endHandle.press('ArrowRight');
  await page.getByRole('button', { name: 'Play the fragment' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  // It stops by itself at the end of the fragment.
  await expect(page.getByRole('button', { name: 'Play the fragment' })).toBeVisible();
  const stopped = await at();
  expect(stopped.paused).toBe(true);
  expect(stopped.time).toBeGreaterThanOrEqual(1.5);
  expect(stopped.time).toBeLessThan(2.5);
});

test('an upright video leaves room for the slider under it', async ({ page }) => {
  await page.getByRole('button', { name: 'Add media' }).click();
  await clipFile(page).setInputFiles({ name: 'upright.webm', mimeType: 'video/webm', buffer: uprightVideo() });
  const video = page.locator('video.media-preview-player');
  await expect(video).toBeVisible();
  await expect.poll(async () => (await video.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height / 2 + 1);
});

test('a start past the end of the recording is said in words', async ({ page }) => {
  await page.getByRole('button', { name: 'Add media' }).click();
  await clipFile(page).setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wav(4, 16) });
  await expect(page.getByRole('slider', { name: 'Fragment start' })).toBeVisible();
  const warning = page.getByText('The fragment starts after the recording ends');
  await expect(warning).toHaveCount(0);
  const start = page.getByLabel('Start', { exact: true });
  await start.fill('9');
  await start.blur();
  await expect(warning).toBeVisible();
  await page.getByRole('slider', { name: 'Fragment start' }).press('Home');
  await expect(start).toHaveValue('0');
  await expect(warning).toHaveCount(0);
});

test('YouTube is loaded only on request, and its slider does not start the video', async ({ page }) => {
  await stubYouTube(page, { duration: 300 });
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  await page.reload();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: 'Add media' }).click();
  await pasteLink(page, 'https://youtu.be/dQw4w9WgXcQ');
  await expect(page.getByRole('slider')).toHaveCount(0);
  await page.getByRole('button', { name: 'Listen and trim' }).click();
  await pull(page, page.getByRole('slider', { name: 'Fragment end' }), -240, 300);
  await expect(page.getByLabel('End', { exact: true })).toHaveValue(/^(59(\.\d)?|1:00(\.\d)?)$/);
  await page.getByRole('slider', { name: 'Fragment start' }).press('PageUp');
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('10');
  expect((await youtube(page).read()).playRequests).toBe(0);
});

test('a pasted audio Data URL is a clip like any other, and can be removed', async ({ page }) => {
  await hand(page, 'paste', 'body', { data: { 'text/plain': 'data:audio/wav;base64,UklGRg==' } });
  await expect(clipSource(page)).toContainText('data:audio/wav;base64,');
  await removeClip(page);
  await expect(clipSource(page)).toHaveCount(0);
});

test('without internet a link is taken by its ending instead of being called neither a picture nor a recording', async ({ page, context }) => {
  await context.setOffline(true);
  await hand(page, 'drop', '.studio-main', { data: { 'text/uri-list': 'https://files.example.test/song.mp3' } });
  await expect(clipSource(page)).toContainText('files.example.test/song.mp3');
  await hand(page, 'drop', '.studio-main', { data: { 'text/uri-list': 'https://files.example.test/cat.png' } });
  await expect(page.getByRole('textbox', { name: 'Image URL or Data URL' })).toHaveValue('https://files.example.test/cat.png');
  await hand(page, 'drop', '.studio-main', { data: { 'text/uri-list': 'https://files.example.test/page' } });
  await expect(toast(page, /No internet, so the link cannot be checked/)).toBeVisible();
});

test('without internet the trimmer does not blame the link, and plays it once the connection is back', async ({ page, context }) => {
  let online = false;
  await page.route('https://files.example.test/song.wav', (route) => (online ? route.fulfill({ body: wav(1), contentType: 'audio/wav' }) : route.abort()));
  await context.setOffline(true);
  await hand(page, 'drop', '.studio-main', { data: { 'text/uri-list': 'https://files.example.test/song.wav' } });
  await expect(toast(page, /No internet, so the recording cannot be played here/)).toBeVisible();
  await expect(toast(page, /may lead to a web page/)).toHaveCount(0);

  online = true;
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'Play the fragment' })).toBeVisible();
  await expect(toast(page, /No internet, so the recording/)).toHaveCount(0);
});
