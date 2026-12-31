import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { openMedia, storedClips, storedLibrary } from './fixtures';
import { clipFile, clipSource, pasteLink, removeClip, serveClip, wav } from './helpers/media';

// An 8x4 picture, wide enough for the crop window to have somewhere to move.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');

const picture = (page: Page) => page.getByRole('img', { name: 'Question image preview' });
const picker = (page: Page) => page.locator('.image-focus-pick');

async function saved(page: Page) {
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  return (await storedLibrary(page)).find((entry) => entry.quiz.title === 'Media quiz')!.quiz;
}

/** Where the focus dot stands, in whole percent of the picture. */
const focusDot = (page: Page) => page.locator('.image-focus-dot').evaluate((dot: HTMLElement) => [Math.round(parseFloat(dot.style.left)), Math.round(parseFloat(dot.style.top))]);

/** Hands the picture box a file the way a drag from the desktop does. */
async function drop(page: Page, name: string, type: string, body: Buffer) {
  const transfer = await page.evaluateHandle(({ name, type, data }) => {
    const list = new DataTransfer();
    list.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type }));
    return list;
  }, { name, type, data: body.toString('base64') });
  await page.locator('.image-drop').dispatchEvent('drop', { dataTransfer: transfer });
}

async function newQuiz(page: Page) {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Media quiz');
  await page.getByRole('textbox', { name: 'Your question' }).fill('What is this?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('A');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('B');
}

/** A picture big enough to click into: the one above is shown at its own 8x4 pixels. */
async function largePicture(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 200 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'teal';
    context.fillRect(0, 0, 400, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(data, 'base64');
}

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
});

test('a picture is dropped, a file that is not a picture is refused', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  await drop(page, 'notes.txt', 'text/plain', Buffer.from('hello'));
  await expect(page.getByText('Only pictures, audio and video can be added.')).toBeVisible();
  await drop(page, 'dot.png', 'image/png', PNG);
  await expect(picture(page)).toBeVisible();
  expect((await saved(page)).questions[0].imageUrl).toMatch(/^data:image\//);
});

test('a picture from disk gets a focus point by click and arrows and is cropped', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  await page.locator('.image-drop input[type="file"]').setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: await largePicture(page) });
  await expect(picture(page)).toBeVisible();
  const box = (await picker(page).boundingBox())!;
  await picker(page).click({ position: { x: box.width * 0.25, y: box.height * 0.75 } });
  await expect(page.locator('.image-focus-dot')).toBeVisible();
  await picker(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await focusDot(page))).toEqual([35, 70]);

  await page.getByRole('button', { name: 'Crop & resize' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '1:1' }).click();
  const shown = dialog.locator('.crop-viewport img');
  const left = () => shown.evaluate((image: HTMLElement) => parseFloat(image.style.left));
  const centred = await left();
  const view = dialog.locator('.crop-viewport');
  await view.focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(left).toBeLessThan(centred);
  const area = (await view.boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 2, area.y + area.height / 2, { steps: 4 });
  await page.mouse.up();
  // Dragged all the way: the picture's left edge sits at the window's left edge, never past it.
  await expect.poll(left).toBe(0);
  const before = await picture(page).getAttribute('src');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(picture(page)).not.toHaveAttribute('src', before!);
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 200);
  // The old focus point means nothing in the new picture.
  await expect(page.locator('.image-focus-dot')).toHaveCount(0);

  await page.getByLabel('Picture description (for screen readers)').fill('A teal square');
  await page.getByRole('slider', { name: 'Starting zoom' }).fill('2');
  await expect(page.getByTestId('start-zoom-preview')).toBeVisible();
  expect((await saved(page)).questions[0]).toMatchObject({ imageAlt: 'A teal square', imageZoom: 2 });
  await page.getByRole('button', { name: 'Edit quiz: Media quiz' }).click();
  await page.locator('.image-actions input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(picture(page)).toHaveJSProperty('naturalWidth', 8);
  await expect(page.getByTestId('start-zoom-preview')).toHaveCount(0);
  await page.locator('.image-actions .danger').click();
  await expect(picture(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add media' })).toBeVisible();
  const removed = (await saved(page)).questions[0] as { imageUrl?: string; imageAlt?: string };
  expect([removed.imageUrl, removed.imageAlt]).toEqual([undefined, undefined]);
});

test('a crop window pushed past an edge does not save the push up, and an untouched picture keeps its framing', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  await page.locator('.image-drop input[type="file"]').setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: await largePicture(page) });
  await page.getByRole('slider', { name: 'Starting zoom' }).fill('2');
  const before = await picture(page).getAttribute('src');

  // Applied without a choice, the whole picture stays as it was.
  await page.getByRole('button', { name: 'Crop & resize' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.crop-viewport img')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(picture(page)).toHaveAttribute('src', before!);
  await expect(page.getByRole('slider', { name: 'Starting zoom' })).toHaveValue('2');

  await page.getByRole('button', { name: 'Crop & resize' }).click();
  const shown = dialog.locator('.crop-viewport img');
  const left = () => shown.evaluate((image: HTMLElement) => Math.round(parseFloat(image.style.left)));
  const view = dialog.locator('.crop-viewport');
  await view.focus();
  // Nothing to move at first, and a later zoom still opens in the middle.
  for (let press = 0; press < 12; press += 1) await page.keyboard.press('Shift+ArrowRight');
  await dialog.getByRole('slider', { name: 'Zoom' }).fill('2');
  await expect.poll(left).toBe(-50);
  // Pushed well past the right edge, one press back moves the window at once.
  await view.focus();
  for (let press = 0; press < 12; press += 1) await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(left).toBe(-100);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(left).toBe(-95);
});

test('a picture from a link, and a link that does not load', async ({ page }) => {
  await page.route('https://pictures.test/**', (route) => route.request().url().endsWith('good.png')
    ? route.fulfill({ body: PNG, contentType: 'image/png' })
    : route.fulfill({ status: 404, body: '' }));
  await newQuiz(page);
  await openMedia(page);
  await page.getByRole('button', { name: 'Or use a link' }).click();
  const field = page.getByLabel('Image URL or Data URL');
  await field.fill('https://pictures.test/gone.png');
  await expect(page.locator('.media-card .form-error')).toBeVisible();
  await field.fill('https://pictures.test/good.png');
  await expect(picture(page)).toBeVisible();
  await expect(page.locator('.media-card .form-error')).toHaveCount(0);
  // Saved straight from the field: the copy that starts on leaving it is waited for.
  expect((await saved(page)).questions[0].imageUrl).toMatch(/^data:image\/png/);
});

test('a clip has a start and an end, or runs to the end of its recording', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  await serveClip(page);
  await pasteLink(page, 'https://example.com/song.mp3');
  await expect(page.locator('audio.media-preview-player')).toBeVisible();
  const start = page.getByLabel('Start', { exact: true });
  const end = page.getByLabel('End', { exact: true });
  await start.fill('3');
  await end.fill('10.5');
  expect((await saved(page)).questions[0]).toMatchObject({ audioStartSec: 3, audioEndSec: 10.5 });
  await page.getByRole('button', { name: 'Edit quiz: Media quiz' }).click();
  await expect(start).toHaveValue('3');
  await end.fill('');
  // Leaving the start empty keeps the old value instead of saving nothing.
  await start.fill('');
  await start.blur();
  await expect(start).toHaveValue('3');
  const question = (await saved(page)).questions[0] as { audioEndSec?: number };
  expect(question.audioEndSec).toBeUndefined();
});

test('an uploaded clip can be heard in the editor and replaced', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  const file = clipFile(page);
  await file.setInputFiles({ name: 'first.wav', mimeType: 'audio/wav', buffer: wav(0.1, 16) });
  await expect(clipSource(page)).toContainText('first.wav');
  const player = page.locator('audio.media-preview-player');
  await expect(player).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.duration)).toBeGreaterThan(0);
  await file.setInputFiles({ name: 'second.wav', mimeType: 'audio/wav', buffer: wav(0.1, 16) });
  await expect(clipSource(page)).toContainText('second.wav');
  expect((await saved(page)).questions[0]).toMatchObject({ uploadedMediaName: 'second.wav' });
});

test('a file that takes the place of another starts without its fragment, the same file again keeps it', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  const file = clipFile(page);
  const start = page.getByLabel('Start', { exact: true });
  const end = page.getByLabel('End', { exact: true });
  const upload = async (name: string, seconds: number) => {
    await file.setInputFiles({ name, mimeType: 'audio/wav', buffer: wav(seconds) });
    await expect(clipSource(page)).toContainText(name);
  };
  await upload('first.wav', 30);
  await start.fill('20');
  await end.fill('25');
  await end.blur();

  await upload('first.wav', 31);
  await expect(start).toHaveValue('20');
  await expect(end).toHaveValue('25');

  await upload('second.wav', 10);
  await expect(start).toHaveValue('0');
  await expect(end).toHaveValue('');
});

test('says when a YouTube video does not exist or must not be embedded', async ({ page }) => {
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  const answers: Record<string, number> = { aaaaaaaaaaa: 400, bbbbbbbbbbb: 404, ccccccccccc: 401, ddddddddddd: 200 };
  await page.route('https://www.youtube.com/oembed**', (route) => {
    const id = new URL(new URL(route.request().url()).searchParams.get('url')!).searchParams.get('v')!;
    return route.fulfill({ status: answers[id], body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await newQuiz(page);
  await openMedia(page);
  const warning = page.locator('.media-card [role="alert"]');
  for (const [id, message] of [['aaaaaaaaaaa', /not found/], ['bbbbbbbbbbb', /not found/], ['ccccccccccc', /does not allow/]] as const) {
    await pasteLink(page, `https://youtu.be/${id}`);
    await expect(warning).toContainText(message);
    await removeClip(page);
  }
  await pasteLink(page, 'https://youtu.be/ddddddddddd');
  await expect(clipSource(page)).toContainText('youtu.be/ddddddddddd');
  await expect(warning).toHaveCount(0);
});

test('missing files are picked all at once and matched by name or question number', async ({ page }) => {
  const question = (id: string, name: string) => ({ id, text: `Sound ${id}?`, options: ['A', 'B'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioSourceType: 'upload', uploadedMediaName: name, uploadedMediaMimeType: 'audio/wav' });
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'three-sounds.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ title: 'Media quiz', description: '', questions: [question('one', 'intro.wav'), question('two', 'bell.wav'), question('three', 'outro.wav')] })),
  });
  await page.getByRole('button', { name: 'Edit quiz: Media quiz' }).click();
  const files = page.locator('input[type="file"][multiple]');
  const upload = (...names: string[]) => files.setInputFiles(names.map((name) => ({ name, mimeType: 'audio/wav', buffer: wav(0.1, 16) })));
  await upload('something-else.wav', 'another.wav');
  await expect(page.getByRole('alert').filter({ hasText: 'something-else.wav' })).toBeVisible();
  // The names the quiz asks for work as they are, in any order and whatever their letter case; a number works too.
  await upload('Outro.WAV', 'intro.wav', 'q2-new-bell.wav', 'stray.wav');
  await expect(files).toHaveCount(0);
  await expect(page.locator('.toast-item').filter({ hasText: 'stray.wav' })).toBeVisible();
  const quiz = await saved(page);
  expect(quiz.questions.map((entry) => (entry as { uploadedMediaName?: string }).uploadedMediaName)).toEqual(['intro.wav', 'q2-new-bell.wav', 'Outro.WAV']);
});

test('cinema mode is on by default for a film only, and the zoom-out after the answer can be switched off', async ({ page }) => {
  await newQuiz(page);
  await openMedia(page);
  const cinema = page.getByRole('checkbox', { name: 'Open in cinema mode' });
  await expect(cinema).toHaveCount(0); // nothing to show yet
  await drop(page, 'large.png', 'image/png', await largePicture(page));
  await expect(cinema).not.toBeChecked();

  const zoomOut = page.getByRole('checkbox', { name: 'Zoom out after the answer' });
  await expect(zoomOut).toHaveCount(0); // only a zoomed picture has something to zoom out of
  await page.getByRole('slider', { name: 'Starting zoom' }).fill('2');
  await expect(zoomOut).toBeChecked();
  await zoomOut.uncheck();
  await cinema.check();

  await page.route(/ytimg\.com|youtube\.com\/oembed/, (route) => route.abort());
  await pasteLink(page, 'https://youtu.be/dQw4w9WgXcQ');
  await expect(cinema).toBeChecked(); // a film follows its own default again
  await page.getByRole('group', { name: 'What the players get' }).getByRole('button', { name: 'Sound only' }).click();
  await expect(cinema).not.toBeChecked();
  await removeClip(page);
  await cinema.check();
  const question = (await saved(page)).questions[0];
  expect(question).toMatchObject({ autoCinema: true, imageRevealZoomOut: false, imageZoom: 2 });
});

test('a link still in its field, or still being checked, is part of the quiz that gets saved', async ({ page }) => {
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  const field = page.getByRole('textbox', { name: 'Paste a link' });

  // Typed, never confirmed with Enter, and saved from the keyboard: the field was never left.
  await field.pressSequentially('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  expect((await storedLibrary(page))[0].quiz.questions[0]).toMatchObject({ audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ' });

  // A slow site: Save is pressed before anybody knows what the link holds.
  let answer = () => {};
  const asked = new Promise<void>((resolve) => { answer = resolve; });
  await page.route('https://slow.test/**', async (route) => {
    await asked;
    await route.fulfill({ body: wav(1), contentType: 'audio/wav' });
  });
  await page.getByRole('button', { name: /Edit.*Media quiz/ }).click();
  await removeClip(page);
  await field.fill('https://slow.test/song.wav');
  await field.press('Enter');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toBeVisible();
  answer();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  await expect.poll(async () => (await storedLibrary(page))[0].quiz.questions[0]).toMatchObject({ audioSourceType: 'url', audioUrl: 'https://slow.test/song.wav' });
});

test('a typed link stays with its question when a shortcut adds the next one', async ({ page }) => {
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  await page.getByRole('textbox', { name: 'Paste a link' }).pressSequentially('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Control+d');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  const { questions } = (await storedLibrary(page))[0].quiz;
  expect(questions.map((question) => question.youtubeVideoId)).toEqual(['dQw4w9WgXcQ', 'dQw4w9WgXcQ']);
});

test('what is written while a picture is being prepared stays', async ({ page }) => {
  // A big photo on a slow phone.
  await page.addInitScript(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) { window.setTimeout(() => read.call(this, blob), 1500); };
  });
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  await page.locator('.image-drop input[type="file"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('textbox', { name: 'Your question' }).fill('Written meanwhile?');
  await expect(picture(page)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your question' })).toHaveValue('Written meanwhile?');
});

test('a picture and a clip still being stored are part of the quiz that gets saved', async ({ page }) => {
  // A big photo on a slow phone, and a browser database that takes its time.
  await page.addInitScript(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) { window.setTimeout(() => read.call(this, blob), 1500); };
    const done = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')!;
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      configurable: true,
      set(handler: (event: Event) => void) {
        done.set!.call(this, this.mode === 'readwrite' ? (event: Event) => window.setTimeout(() => handler.call(this, event), 1500) : handler);
      },
    });
  });
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  await page.locator('.image-drop input[type="file"]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await clipFile(page).setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wav(1) });
  await page.keyboard.press('Control+s');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  const [question] = (await storedLibrary(page))[0].quiz.questions;
  expect(question).toMatchObject({ audioSourceType: 'upload', uploadedMediaName: 'song.wav' });
  expect(question.imageUrl).toMatch(/^data:image\/png/);
});

test('a clip still being stored when the editor is left is not kept in the browser', async ({ page }) => {
  await page.addInitScript(() => {
    const done = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')!;
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      configurable: true,
      set(handler: (event: Event) => void) {
        done.set!.call(this, this.mode === 'readwrite' ? (event: Event) => window.setTimeout(() => handler.call(this, event), 1000) : handler);
      },
    });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await openMedia(page);
  await clipFile(page).setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wav(1) });
  await page.getByRole('button', { name: 'Back' }).first().click();
  const discard = page.getByRole('button', { name: /Discard/ });
  if (await discard.isVisible()) await discard.click();
  await expect(page.getByRole('button', { name: /Create quiz/ })).toBeVisible();
  // Past the moment the copy lands.
  await page.waitForTimeout(2500);
  expect(await storedClips(page)).toBe(0);
});

test('a picture link saved from the keyboard while still in its field is copied into the quiz', async ({ page }) => {
  await page.route('https://pictures.test/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  await page.getByRole('button', { name: 'Or use a link' }).click();
  await page.getByLabel('Image URL or Data URL').fill('https://pictures.test/good.png');
  await expect(picture(page)).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Media quiz' })).toBeVisible();
  expect((await storedLibrary(page))[0].quiz.questions[0].imageUrl).toMatch(/^data:image\/png/);
});

test('a picture link pasted with spaces around it still shows and is copied', async ({ page }) => {
  await page.route('https://pictures.test/**', (route) => route.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  await page.getByRole('button', { name: 'Or use a link' }).click();
  await page.getByLabel('Image URL or Data URL').fill('  https://pictures.test/good.png ');
  await expect(picture(page)).toBeVisible();
  await page.getByLabel('Image URL or Data URL').blur();
  await expect(picture(page)).toHaveAttribute('src', /^data:image\/png/);
});

test('editing shortcuts stay in the link field: only those that save or move leave it', async ({ page }) => {
  await page.goto('./');
  await newQuiz(page);
  await openMedia(page);
  const field = page.getByRole('textbox', { name: 'Paste a link' });
  await field.pressSequentially('not a link yet');
  await page.keyboard.press('Control+a');
  await expect(field).toBeFocused();
  await page.keyboard.type('https://youtu.be/dQw4w9WgXcQ');
  await expect(field).toHaveValue('https://youtu.be/dQw4w9WgXcQ');
});

test('leaving asks while a link is still in its field or still being checked', async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => { answer = resolve; });
  await page.route('https://slow.test/**', async (route) => {
    await asked;
    await route.fulfill({ body: wav(1), contentType: 'audio/wav' });
  });
  await page.goto('./');
  await newQuiz(page);
  await saved(page);
  const edit = () => page.getByRole('button', { name: /Edit.*Media quiz/ }).click();
  const question = page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ hasText: 'Discard' });
  const keep = () => question.getByRole('button', { name: 'Keep editing' }).click();

  // Typed, never confirmed, and left with the browser's or the phone's Back: the field keeps the focus.
  await edit();
  await openMedia(page);
  await page.getByRole('textbox', { name: 'Paste a link' }).pressSequentially('https://youtu.be/dQw4w9WgXcQ');
  await page.goBack();
  await keep();
  await page.getByRole('button', { name: 'Back to library' }).click();
  await question.getByRole('button', { name: 'Discard changes' }).click();

  // Nothing is in the quiz yet while the site is slow to say what the link holds.
  await edit();
  await openMedia(page);
  const field = page.getByRole('textbox', { name: 'Paste a link' });
  await field.fill('https://slow.test/song.wav');
  await field.press('Enter');
  await page.getByRole('button', { name: 'Back to library' }).click();
  await keep();
  answer();
  await expect(page.getByRole('textbox', { name: 'Paste a link' })).toHaveCount(0);
  await saved(page);
  expect((await storedLibrary(page))[0].quiz.questions[0]).toMatchObject({ audioSourceType: 'url', audioUrl: 'https://slow.test/song.wav' });
});

/** An answer of the wiki's API about one file. */
const wikiAnswer = (info: object) => ({ body: JSON.stringify({ query: { pages: [{ videoinfo: [info] }] } }), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } });

test('a Wikimedia file page stands for its file, a recording as its MP3 copy', async ({ page }) => {
  const mp3 = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Big_bell.ogg/Big_bell.ogg.mp3';
  const asked: string[] = [];
  await page.route('https://commons.wikimedia.org/w/api.php**', (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('titles')!);
    return route.fulfill(wikiAnswer({ url: 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Big_bell.ogg', mime: 'application/ogg', derivatives: [{ src: mp3, type: 'audio/mpeg' }] }));
  });
  await serveClip(page, mp3);
  await newQuiz(page);
  await openMedia(page);
  await pasteLink(page, 'https://commons.wikimedia.org/wiki/File:Big_bell.ogg');
  await expect(clipSource(page)).toContainText('Wikimedia Commons');
  await expect(clipSource(page).getByRole('link', { name: 'Big_bell.ogg' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Big_bell.ogg');
  await expect(page.locator('audio.media-preview-player')).toBeVisible();
  expect(asked).toEqual(['File:Big_bell.ogg']);
  expect((await saved(page)).questions[0]).toMatchObject({ audioSourceType: 'url', audioUrl: mp3 });
});

test('a Wikimedia film pasted without internet gets the copy that plays once the connection is back, or the quiz is opened again', async ({ page, context }) => {
  const copy = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a1/Film.ogv/Film.ogv.480p.vp9.webm';
  const redirect = 'https://commons.wikimedia.org/wiki/Special:FilePath/Film.ogv';
  let answers = false;
  await page.route('https://commons.wikimedia.org/w/api.php**', (route) => answers
    ? route.fulfill(wikiAnswer({ url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Film.ogv', mime: 'application/ogg', derivatives: [{ src: copy, type: 'video/webm; codecs="vp9"', height: 480 }] }))
    : route.abort());
  await page.route(redirect, (route) => route.abort());
  await serveClip(page, copy);
  await newQuiz(page);
  await openMedia(page);
  await context.setOffline(true);
  await pasteLink(page, 'https://commons.wikimedia.org/wiki/File:Film.ogv');
  const film = page.locator('video.media-preview-player');
  await expect(film).toHaveAttribute('src', redirect);

  // The connection is back, but the wiki does not answer yet: the link stays, and is saved as it is.
  await context.setOffline(false);
  expect((await saved(page)).questions[0]).toMatchObject({ audioUrl: redirect });

  answers = true;
  await page.getByRole('button', { name: 'Edit quiz: Media quiz' }).click();
  await expect(film).toHaveAttribute('src', copy);
  await expect(page.getByText('A Wikimedia link now points at the copy that works everywhere')).toBeVisible();
  // Undone, it stays as the author wants it.
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(film).toHaveAttribute('src', redirect);
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(film).toHaveAttribute('src', redirect);
});

test('a Wikimedia link left by a paste without internet is taken care of when the connection comes back', async ({ page, context }) => {
  const mp3 = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Big_bell.ogg/Big_bell.ogg.mp3';
  await page.route('https://commons.wikimedia.org/w/api.php**', (route) => route.fulfill(wikiAnswer({ url: 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Big_bell.ogg', mime: 'application/ogg', derivatives: [{ src: mp3, type: 'audio/mpeg' }] })));
  await serveClip(page, mp3);
  await newQuiz(page);
  await openMedia(page);
  await context.setOffline(true);
  await pasteLink(page, 'https://commons.wikimedia.org/wiki/File:Big_bell.ogg');
  await expect(clipSource(page)).toContainText('Wikimedia Commons');
  await context.setOffline(false);
  await expect(page.locator('audio.media-preview-player')).toHaveAttribute('src', mp3);
  expect((await saved(page)).questions[0]).toMatchObject({ audioSourceType: 'url', audioUrl: mp3 });
});

test('a Wikimedia picture page typed into the picture field becomes the picture', async ({ page }) => {
  const file = 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Dot.png';
  await page.route('https://commons.wikimedia.org/w/api.php**', (route) => route.fulfill(wikiAnswer({ url: file, thumburl: file, mime: 'image/png' })));
  await page.route(file, (route) => route.fulfill({ body: PNG, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  await newQuiz(page);
  await openMedia(page);
  await page.getByRole('button', { name: 'Or use a link' }).click();
  await page.getByLabel('Image URL or Data URL').fill('https://commons.wikimedia.org/wiki/File:Dot.png');
  await page.getByLabel('Image URL or Data URL').blur();
  await expect(picture(page)).toHaveAttribute('src', /^data:image\/png/);
});

test('a Jamendo track link plays its stream; a missing track and another service are refused with the reason', async ({ page }) => {
  await page.route('https://prod-1.storage.jamendo.com/**', (route) => new URL(route.request().url()).searchParams.get('trackid') === '7'
    ? route.fulfill({ body: wav(1), contentType: 'audio/wav' })
    : route.fulfill({ status: 404, body: '' }));
  await newQuiz(page);
  await openMedia(page);
  const field = page.getByRole('textbox', { name: 'Paste a link' });
  await pasteLink(page, 'https://open.spotify.com/track/abc');
  await expect(page.getByRole('alert').filter({ hasText: 'Spotify is not supported' })).toBeVisible();
  // The refused link stays in the field to be corrected.
  await expect(field).toHaveValue('https://open.spotify.com/track/abc');
  await pasteLink(page, 'https://www.jamendo.com/track/8/nothing');
  await expect(page.getByText('There is no such file or track.')).toBeVisible();
  await pasteLink(page, 'https://www.jamendo.com/track/7/bells');
  await expect(clipSource(page)).toContainText('Jamendo');
  expect((await saved(page)).questions[0]).toMatchObject({ audioSourceType: 'url', audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=7&format=mp32' });
});
