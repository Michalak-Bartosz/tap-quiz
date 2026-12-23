import { expect, test, type BrowserContext } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { expectZoomedOut, recordReveal } from './helpers/reveal';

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



const quiz = (timeLimit: number, media: Record<string, boolean>) => ({ title: 'Host zoom quiz', description: '', questions: [
  { id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit, imageUrl: png(400, 300), imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3, ...media },
  { id: 'n', text: 'Second?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30 },
] });

async function startRoom(context: BrowserContext, timeLimit: number, media: Record<string, boolean> = {}) {
  await context.addInitScript((q) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'hz', quiz: q }]));
  }, quiz(timeLimit, media));
  const host = await context.newPage();
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Host zoom quiz' }).locator('.quiz-select').click();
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
  await host.bringToFront(); // a page in the background does not tick its animation clock
  return { host, phone };
}

async function expectGlide(page: import('@playwright/test').Page) {
  const samples = await expectZoomedOut(page);
  // Between the two ends there are intermediate frames and the scale never goes back up.
  expect(samples.filter((value) => value > 1.15 && value < 2.85).length).toBeGreaterThan(4);
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeLessThanOrEqual(samples[i - 1] + 0.01);
}

test('the summary picture glides out on the Host after End question', async ({ context }) => {
  const { host } = await startRoom(context, 30);
  await recordReveal(host);
  await host.getByRole('button', { name: /End question/ }).click();
  await expectGlide(host);
});

test('the summary picture glides out on the Host when every Player answered (auto end)', async ({ context }) => {
  const { host, phone } = await startRoom(context, 30);
  await recordReveal(host);
  await phone.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await expectGlide(host);
});

test('the summary picture glides out on the Host when time runs out', async ({ context }) => {
  const { host } = await startRoom(context, 5);
  await recordReveal(host);
  await expect(host.locator('.reveal-image img')).toBeVisible({ timeout: 15_000 });
  await expectGlide(host);
});

test('a question can open its picture in cinema mode and keep it zoomed after the answer', async ({ context }) => {
  const { host } = await startRoom(context, 30, { autoCinema: true, imageRevealZoomOut: false });
  await expect(host.locator('.host-question-body')).toHaveClass(/is-cinema/);
  await host.screenshot({ path: '/tmp/cinema-picture.png' });
  await host.keyboard.press('f');
  await host.getByRole('button', { name: /End question/ }).click();
  const picture = host.locator('.reveal-image img');
  await expect(picture).toBeVisible();
  // Longer than the pause before a zoom-out starts and the glide itself.
  await host.waitForTimeout(2500);
  expect(await picture.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a)).toBeCloseTo(3, 1);
});
