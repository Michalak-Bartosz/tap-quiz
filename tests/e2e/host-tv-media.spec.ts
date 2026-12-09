import { expect, test } from '@playwright/test';
import { deflateSync } from 'node:zlib';

function tallPng(): string {
  // A 300x900 solid PNG built in the test so no asset has to be committed.
  const width = 300; const height = 900;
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
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

// Regression: scaling the Host up for a TV also scaled the image cap, so a tall picture pushed the answer tiles off a 1080p screen.
test('a tall question image leaves the answer tiles on screen at 1080p', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'tm', quiz }]));
  }, { title: 'Tall image quiz', description: '', questions: [{ id: 'a', text: 'Tall image?', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl: tallPng() }] });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Tall image quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phone = await context.newPage();
  await phone.goto(link);
  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  const image = host.locator('.host-question-image');
  await expect(image).toBeVisible();
  const box = await image.boundingBox();
  // Two columns at 1080p: the picture is big (it used to be capped at 34% of the height) but never pushes the tiles off screen.
  expect(box!.height).toBeGreaterThanOrEqual(1080 * 0.4);
  expect(box!.height).toBeLessThanOrEqual(1080 * 0.75);
  const lastTile = await host.locator('.answer-option').last().boundingBox();
  expect(lastTile!.y + lastTile!.height).toBeLessThanOrEqual(1080);
  await context.close();
});
