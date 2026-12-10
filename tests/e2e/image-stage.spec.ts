import { expect, test } from '@playwright/test';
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

const question = (id: string, imageUrl: string) => ({ id, text: `Picture ${id}?`, options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl });

async function startPractice(page: import('@playwright/test').Page, imageUrl: string) {
  await page.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'is', quiz }]));
  }, { title: 'Stage quiz', description: '', questions: [question('a', imageUrl)] });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Stage quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.image-stage, .image-stage-error')).toBeVisible();
}

test('the picture zooms with Ctrl+wheel and keys, resets, and opens cinema on click and F, leaving with Esc', async ({ page }) => {
  await startPractice(page, png(400, 300));
  const stage = page.locator('.image-stage');
  const img = stage.locator('img');
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  const reset = stage.getByRole('button', { name: 'Reset zoom' });
  await expect(reset).toBeVisible();
  await page.keyboard.press('0');
  await expect(reset).toHaveCount(0);
  await page.keyboard.press('+');
  await expect(reset).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await reset.click();
  await expect(reset).toHaveCount(0);

  const toggle = page.locator('.cinema-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await stage.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('f');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('f');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('a picture that does not load shows a notice with a retry button and no empty hole', async ({ page }) => {
  await startPractice(page, 'https://images.example.invalid/missing.png');
  const notice = page.locator('.image-stage-error');
  await expect(notice).toContainText('could not be loaded');
  await expect(notice.getByRole('button', { name: 'Try again' })).toBeVisible();
  await notice.getByRole('button', { name: 'Try again' }).click();
  await expect(notice).toBeVisible();
});
