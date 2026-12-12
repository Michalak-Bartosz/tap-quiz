import { expect, test, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

function png(width: number, height: number): string {
  const raw = Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 120)])));
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buffer: Buffer) => { let c = 0xffffffff; for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(body));
    return Buffer.concat([head, body, tail]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${file.toString('base64')}`;
}



/** The visible part of the picture, as fractions of the picture: the same numbers must come out in the editor, Practice and on the Host. */
const crop = (page: Page, selector: string) => page.locator(selector).evaluate((img) => {
  // Screen pixels on both sides: the TV and 4K Host zoom the page with CSS zoom, where the transform matrix (layout pixels) and the box rectangle (screen pixels) differ.
  const box = img.parentElement!.getBoundingClientRect();
  const picture = img.getBoundingClientRect();
  return { x: (box.left - picture.left) / picture.width, y: (box.top - picture.top) / picture.height, w: box.width / picture.width, ratio: box.width / box.height };
});

const PICTURES = [
  { name: 'wide', width: 600, height: 200, focus: { x: 0.8, y: 0.3 }, zoom: 2.5 },
  { name: 'tall', width: 200, height: 500, focus: { x: 0.3, y: 0.85 }, zoom: 3 },
];
const SHAPES = [{ width: 390, height: 844 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }];

for (const picture of PICTURES) {
  test(`the ${picture.name} picture shows the same detail in the editor, Practice and on the Host on every screen size`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    const quiz = { title: 'Crop quiz', description: '', questions: [
      { id: 'c', text: 'Which detail?', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(picture.width, picture.height), imageFocus: picture.focus, imageZoom: picture.zoom },
    ] };
    await context.addInitScript((q) => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'cq', quiz: q }]));
    }, quiz);
    const page = await context.newPage();
    await page.goto('/');
    const card = page.locator('.quiz-card').filter({ hasText: 'Crop quiz' });

    // Editor: the preview under the zoom slider and the Host preview.
    await card.getByRole('button', { name: 'Edit quiz' }).click();
    const sliderPreview = page.getByTestId('start-zoom-preview').locator('img');
    await expect(sliderPreview).toBeVisible();
    const reference = await crop(page, '[data-testid="start-zoom-preview"] img');
    const hostPreview = page.locator('.preview-host .image-stage img');
    await expect(hostPreview).toBeVisible();
    await expect.poll(async () => (await crop(page, '.preview-host .image-stage img')).w).toBeCloseTo(reference.w, 1);
    const preview = await crop(page, '.preview-host .image-stage img');
    expect(preview.x).toBeCloseTo(reference.x, 1);
    expect(preview.y).toBeCloseTo(reference.y, 1);
    expect(preview.ratio).toBeCloseTo(picture.width / picture.height, 1);

    // Practice on three screen sizes: the box has the picture's proportions and shows the same detail.
    for (const shape of SHAPES) {
      await page.setViewportSize(shape);
      await page.goto('/');
      await card.getByRole('button', { name: /Practice solo/ }).click();
      await page.getByRole('button', { name: /Start practice/ }).click();
      await expect(page.locator('.image-stage.is-fitted img')).toBeVisible();
      await expect.poll(async () => (await crop(page, '.image-stage img')).w, { timeout: 5000 }).toBeCloseTo(reference.w, 1);
      const played = await crop(page, '.image-stage img');
      expect(played.x).toBeCloseTo(reference.x, 1);
      expect(played.y).toBeCloseTo(reference.y, 1);
      expect(played.ratio).toBeCloseTo(picture.width / picture.height, 1);
    }

    // Host on the same sizes (a phone joins, the question opens).
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await card.locator('.quiz-select').click();
    await page.getByRole('button', { name: /Set up a Room/ }).click();
    await page.getByRole('button', { name: /Create Room/ }).click();
    const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(page.locator('.roster-player')).toHaveCount(1);
    await page.bringToFront();
    await page.getByRole('button', { name: /Start game/ }).click();
    for (const shape of SHAPES) {
      await page.setViewportSize(shape);
      await expect(page.locator('.image-stage.is-fitted img')).toBeVisible();
      await expect.poll(async () => (await crop(page, '.image-stage img')).w, { timeout: 5000 }).toBeCloseTo(reference.w, 1);
      const hosted = await crop(page, '.image-stage img');
      expect(hosted.x).toBeCloseTo(reference.x, 1);
      expect(hosted.y).toBeCloseTo(reference.y, 1);
      expect(hosted.ratio).toBeCloseTo(picture.width / picture.height, 1);
    }
    await context.close();
  });
}

for (const picture of [...PICTURES, { name: 'square', width: 300, height: 300, focus: { x: 0.2, y: 0.7 }, zoom: 2 }]) {
  test(`cinema mode shows the same detail of the ${picture.name} picture as the normal view, only larger`, async ({ page }) => {
    const quiz = { title: 'Cinema quiz', description: '', questions: [
      { id: 'c', text: 'Which detail?', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(picture.width, picture.height), imageFocus: picture.focus, imageZoom: picture.zoom },
    ] };
    await page.addInitScript((q) => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'cq', quiz: q }]));
    }, quiz);
    for (const shape of SHAPES) {
      await page.setViewportSize(shape);
      await page.goto('/');
      await page.locator('.quiz-card').filter({ hasText: 'Cinema quiz' }).getByRole('button', { name: /Practice solo/ }).click();
      await page.getByRole('button', { name: /Start practice/ }).click();
      await expect(page.locator('.image-stage.is-fitted img')).toBeVisible();
      await page.waitForTimeout(400);
      const normal = await crop(page, '.image-stage img');
      const normalWidth = (await page.locator('.image-stage').boundingBox())!.width;
      await page.keyboard.press('f');
      await expect(page.locator('.cinema-toggle')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await page.locator('.image-stage').boundingBox())!.width, { timeout: 5000 }).toBeGreaterThan(normalWidth);
      await expect.poll(async () => { const c = await crop(page, '.image-stage img'); return Math.abs(c.w - normal.w) + Math.abs(c.x - normal.x) + Math.abs(c.y - normal.y); }, { timeout: 10000 }).toBeLessThan(0.005);
      const cinema = await crop(page, '.image-stage img');
      expect(cinema.x).toBeCloseTo(normal.x, 2);
      expect(cinema.y).toBeCloseTo(normal.y, 2);
      expect(cinema.ratio).toBeCloseTo(picture.width / picture.height, 1);
    }
  });
}

for (const picture of PICTURES) {
  test(`on the Host the ${picture.name} picture keeps its detail in cinema mode`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const quiz = { title: 'Host cinema quiz', description: '', questions: [
      { id: 'c', text: 'Which detail?', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(picture.width, picture.height), imageFocus: picture.focus, imageZoom: picture.zoom },
    ] };
    await context.addInitScript((q) => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'cq', quiz: q }]));
    }, quiz);
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Host cinema quiz' }).locator('.quiz-select').click();
    await page.getByRole('button', { name: /Set up a Room/ }).click();
    await page.getByRole('button', { name: /Create Room/ }).click();
    const link = await page.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(page.locator('.roster-player')).toHaveCount(1);
    await page.bringToFront();
    await page.getByRole('button', { name: /Start game/ }).click();
    for (const shape of SHAPES.slice(1)) {
      await page.setViewportSize(shape);
      await expect(page.locator('.image-stage.is-fitted img')).toBeVisible();
      await page.waitForTimeout(400);
      const normal = await crop(page, '.image-stage img');
      const normalWidth = (await page.locator('.image-stage').boundingBox())!.width;
      await page.keyboard.press('f');
      await expect(page.locator('.cinema-toggle')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await page.locator('.image-stage').boundingBox())!.width, { timeout: 5000 }).toBeGreaterThan(normalWidth);
      await expect.poll(async () => { const c = await crop(page, '.image-stage img'); return Math.abs(c.w - normal.w) + Math.abs(c.x - normal.x) + Math.abs(c.y - normal.y); }, { timeout: 10000 }).toBeLessThan(0.005);
      const cinema = await crop(page, '.image-stage img');
      expect(cinema.x).toBeCloseTo(normal.x, 2);
      expect(cinema.y).toBeCloseTo(normal.y, 2);
      expect(cinema.ratio).toBeCloseTo(picture.width / picture.height, 1);
      await page.keyboard.press('f');
      await expect(page.locator('.cinema-toggle')).toHaveAttribute('aria-pressed', 'false');
    }
    await context.close();
  });
}
