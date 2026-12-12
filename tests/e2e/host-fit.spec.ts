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

const PICTURES = { wide: [600, 200], tall: [200, 500], square: [300, 300] } as const;
const SHORT = { text: 'Which one?', options: ['Paris', 'Rome', 'Oslo', 'Kyiv'] };
const LONG = {
  text: 'Which of these famous landmarks is shown in this photograph taken from the river at sunset, and in which city is it located?',
  options: ['The Eiffel Tower in Paris, France', 'The Colosseum in Rome, Italy', 'The Opera House in Sydney, Australia', 'Big Ben in London, United Kingdom'],
};

// Regression: a question with a picture made the Host page scroll even though the answers had room: the picture's height reserve was ~20px short of the real page chrome, and four stacked tiles did not shrink with the window height.
for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
  test(`a question with a picture and answers fits the Host screen without scrolling (${viewport.width}x${viewport.height})`, async ({ browser }) => {
    const wide = viewport.height >= 1000;
    const questions = Object.entries(PICTURES).flatMap(([name, [w, h]]) => [
      ...[2, 4].map((n) => ({ id: `${name}-short-${n}`, ...SHORT, options: SHORT.options.slice(0, n) })),
      { id: `${name}-long-2`, ...LONG, options: LONG.options.slice(0, 2) },
      ...(wide ? [{ id: `${name}-long-4`, ...LONG }] : []),
    ].map((q) => ({ ...q, correctOptionIndex: 0, timeLimit: 30, imageUrl: png(w, h) })));
    const context = await browser.newContext({ viewport });
    await context.addInitScript((quiz) => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'hf', quiz }]));
    }, { title: 'Fit quiz', description: '', questions });
    const host = await context.newPage();
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'Fit quiz' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const phone = await context.newPage();
    await phone.goto(link);
    await phone.getByLabel('Your name').fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await host.getByRole('button', { name: /Start game/ }).click();
    for (let i = 0; i < questions.length; i++) {
      await expect(host.locator('.host-question-image')).toBeVisible();
      await expect(host.locator('.stage-question h2')).toHaveText(questions[i].text);
      await host.waitForTimeout(150);
      const over = await host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      expect.soft(over, `${questions[i].id} scrolls by ${over}px`).toBeLessThanOrEqual(1);
      if (i === questions.length - 1) break;
      await host.getByRole('button', { name: /End question/ }).click();
      await host.getByRole('button', { name: /Next question/ }).click();
    }
    await context.close();
  });
}
