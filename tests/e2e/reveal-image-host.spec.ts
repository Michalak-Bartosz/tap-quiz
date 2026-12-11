import { expect, test, type BrowserContext } from '@playwright/test';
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



const quiz = (timeLimit: number) => ({ title: 'Host zoom quiz', description: '', questions: [
  { id: 'z', text: 'What is in the corner?', options: ['A tree', 'A house', 'A boat', 'A cat'], correctOptionIndex: 0, timeLimit, imageUrl: png(400, 300), imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3 },
  { id: 'n', text: 'Second?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 30 },
] });

async function startRoom(context: BrowserContext, timeLimit: number) {
  await context.addInitScript((q) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'hz', quiz: q }]));
  }, quiz(timeLimit));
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

/** Records the picture's scale every 40 ms from the moment the summary picture exists, so the glide itself is measured, not only its end. */
const record = (page: import('@playwright/test').Page) => page.evaluate(() => new Promise<number[]>((resolve) => {
  const samples: number[] = [];
  const timer = setInterval(() => {
    const img = document.querySelector('.reveal-image img');
    if (img) { samples.push(new DOMMatrixReadOnly(getComputedStyle(img).transform).a); }
    if (samples.length >= 100) { clearInterval(timer); resolve(samples); }
  }, 40);
}));

function expectGlide(samples: number[]) {
  expect(samples[0]).toBeGreaterThan(2.5);
  expect(samples.at(-1)!).toBeCloseTo(1, 1);
  // Between the two ends there are intermediate frames and the scale never goes back up.
  expect(samples.filter((value) => value > 1.15 && value < 2.85).length).toBeGreaterThan(4);
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeLessThanOrEqual(samples[i - 1] + 0.01);
}

test('the summary picture glides out on the Host after End question', async ({ context }) => {
  const { host } = await startRoom(context, 30);
  await host.getByRole('button', { name: /End question/ }).click();
  expectGlide(await record(host));
});

test('the summary picture glides out on the Host when every Player answered (auto end)', async ({ context }) => {
  const { host, phone } = await startRoom(context, 30);
  await phone.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await expect(host.locator('.reveal-image img')).toBeVisible({ timeout: 15_000 });
  expectGlide(await record(host));
});

test('the summary picture glides out on the Host when time runs out', async ({ context }) => {
  const { host } = await startRoom(context, 5);
  await expect(host.locator('.reveal-image img')).toBeVisible({ timeout: 15_000 });
  expectGlide(await record(host));
});
