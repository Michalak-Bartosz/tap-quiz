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


const QUIZ = { title: 'Reveal picture quiz', description: '', questions: [
  { id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(400, 300), imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3 },
  { id: 'n', text: 'Plain picture?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30, imageUrl: png(400, 300) },
] };

const SHAPES = [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }];
const imageScale = (page: Page) => page.locator('.reveal-image img').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

async function seed(page: Page, reducedMotion = false) {
  await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  await page.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'rp', quiz }]));
  }, QUIZ);
}

for (const shape of SHAPES) {
  test(`Practice feedback keeps the zoomed picture, fits the screen and zooms out to the whole frame (${shape.width}x${shape.height})`, async ({ page }) => {
    await page.setViewportSize(shape);
    await seed(page);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await expect(page.locator('.image-stage').getByRole('button', { name: 'Reset zoom' })).toContainText('300%');
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await expect(page.locator('.reveal-image img')).toBeVisible();
    expect(await imageScale(page)).toBeGreaterThan(2.5);
    await expect.poll(() => imageScale(page), { timeout: 6000 }).toBeCloseTo(1, 1);
    await expect(page.locator('.reveal-image').getByRole('button', { name: 'Reset zoom' })).toHaveCount(0);
    const next = page.locator('.practice-feedback .button-primary');
    const box = (await next.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    // The next question has no starting zoom: its feedback shows no extra picture.
    await next.click();
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    await expect(page.locator('.reveal-image')).toHaveCount(0);
  });
}

test('with reduced motion the picture settles on the whole frame without a glide', async ({ page }) => {
  await seed(page, true);
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await page.locator('.answer-board .answer-option').nth(1).click();
  await expect(page.locator('.reveal-image img')).toBeVisible();
  await expect.poll(() => imageScale(page), { timeout: 4000 }).toBeCloseTo(1, 1);
  const transition = await page.locator('.reveal-image img').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(parseFloat(transition)).toBeLessThan(0.001);
});

for (const shape of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 800, height: 1000 }]) {
  test(`Host summary keeps the zoomed picture and zooms out, answers, score and Next stay on screen (${shape.width}x${shape.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: shape });
    const host = await context.newPage();
    await seed(host);
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await host.getByRole('button', { name: /Start game/ }).click();
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.correct-reveal')).toBeVisible();
    await expect(host.locator('.reveal-image img')).toBeVisible();
    expect(await imageScale(host)).toBeGreaterThan(2.5);
    await expect.poll(() => imageScale(host), { timeout: 6000 }).toBeCloseTo(1, 1);
    const next = host.getByRole('button', { name: /Next question/ });
    const box = (await next.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    const image = (await host.locator('.reveal-image').boundingBox())!;
    expect(image.y + image.height).toBeLessThanOrEqual(shape.height);
    expect(image.height).toBeGreaterThan(120);
    await next.click();
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.correct-reveal')).toBeVisible();
    await expect(host.locator('.reveal-image')).toHaveCount(0);
    await context.close();
  });
}

test('the Practice summary picture uses the free space (not a thumbnail) on phone and desktop', async ({ page }) => {
  await seed(page);
  for (const [shape, minHeight] of [[{ width: 390, height: 844 }, 200], [{ width: 1280, height: 720 }, 330], [{ width: 844, height: 390 }, 160]] as const) {
    await page.setViewportSize(shape);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /Start practice/ }).click();
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.reveal-image img')).toBeVisible();
    const box = (await page.locator('.reveal-image').boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(minHeight);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
});
