import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { stubYouTube } from './helpers/youtube';
import { clipFile, clipSource, pasteLink, removeClip, wav } from './helpers/media';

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

test('the fragment of a recording is marked while listening to it', async ({ page }) => {
  await page.getByRole('button', { name: 'Add media' }).click();
  await clipFile(page).setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wav(4, 16) });
  const player = page.locator('audio.media-preview-player');
  const seek = (seconds: number) => player.evaluate((audio: HTMLAudioElement, at) => { audio.currentTime = at; }, seconds);
  const startHere = page.getByRole('button', { name: 'Start here' });
  const endHere = page.getByRole('button', { name: 'End here' });
  await seek(1);
  await expect(page.getByText('Now: 0:01')).toBeVisible();
  await startHere.click();
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('1');
  await expect(endHere).toBeDisabled();
  await seek(2);
  await endHere.click();
  await expect(page.getByLabel('End', { exact: true })).toHaveValue('2');
  await page.getByRole('button', { name: 'Play the fragment' }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  // It stops by itself at the marked end.
  await expect(page.getByRole('button', { name: 'Play the fragment' })).toBeVisible();
  const at = await player.evaluate((audio: HTMLAudioElement) => ({ paused: audio.paused, time: audio.currentTime }));
  expect(at.paused).toBe(true);
  expect(at.time).toBeGreaterThanOrEqual(2);
  expect(at.time).toBeLessThan(3);
  // Marking a start past the end drops the end.
  await seek(3);
  await startHere.click();
  await expect(page.getByLabel('End', { exact: true })).toHaveValue('');
});

test('YouTube is loaded only on request, then marks the fragment from where it stands', async ({ page }) => {
  await stubYouTube(page, { currentTime: 75 });
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  await page.reload();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: 'Add media' }).click();
  await pasteLink(page, 'https://youtu.be/dQw4w9WgXcQ');
  await page.getByRole('button', { name: 'Listen and trim' }).click();
  await page.getByRole('button', { name: 'Start here' }).click();
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('1:15');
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
  await expect(page.getByRole('button', { name: 'Set as start' }).or(page.getByRole('button', { name: 'Start here' }))).toBeVisible();
  await expect(toast(page, /No internet, so the recording/)).toHaveCount(0);
});
