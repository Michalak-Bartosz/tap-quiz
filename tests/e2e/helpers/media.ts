import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';

/** Test media built in the test, so no asset has to be committed. */

/** A solid grey PNG of the size, as a data link. */
export function png(width: number, height: number): string {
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

/** Seconds of silence as a WAV file (mono, 8 kHz), so a clip really plays and really ends. */
export function wav(seconds: number, bits: 8 | 16 = 8): Buffer {
  const rate = 8000;
  const frame = bits / 8;
  const size = Math.round(rate * seconds) * frame;
  // 8-bit samples are unsigned, so their silence is the middle of the range.
  const file = Buffer.alloc(44 + size, bits === 8 ? 128 : 0);
  file.write('RIFF', 0); file.writeUInt32LE(36 + size, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate * frame, 28); file.writeUInt16LE(frame, 32); file.writeUInt16LE(bits, 34);
  file.write('data', 36); file.writeUInt32LE(size, 40);
  return file;
}

/** Two seconds of an upright grey video, 18 by 32 pixels (WebM). */
export const uprightVideo = () => Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAImEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEeTbuMU6uEHFO7a1OsggIQ7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAxV0GNTGF2ZjYwLjE2LjEwMUSJiECfQAAAAAAAFlSua8GuAQAAAAAAADjXgQFzxYgGmtO5TR+0nJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhB3NZQDgibCBErqBIJqBAhJUw2f8c3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDFzc9ZjwItjxYgGmtO5TR+0nGfIoUWjh0VOQ09ERVJEh5RMYXZjNjAuMzEuMTAyIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDIuMDAwMDAwMDAwAB9DtnXs54EAo6KBAACAMAIAnQEqEgAgAABHCIWFiIWEiAICAAeRKNlg/mgAo5WBAfQAsQEAARAQABgAGFgv9AAIcACjlYED6ACxAQABEBAAGAAYWC/0AAhwAKOVgQXcALEBAAEQEAAYABhYL/QACHAAHFO7a5G7j7OBALeK94EB8YIBn/CBAw==', 'base64');

/** The editor's one link field, confirmed as with the keyboard. */
export async function pasteLink(page: Page, link: string) {
  const field = page.getByRole('textbox', { name: 'Paste a link' });
  await field.fill(link);
  await field.press('Enter');
}

/** The file input of the open question's clip, whether it has one already or not. */
export const clipFile = (page: Page) => page.locator('.clip-file input[type="file"], .media-upload input[type="file"]');

/** What the clip card says the clip is: its service and its name. */
export const clipSource = (page: Page) => page.locator('.clip-source');

/** Serves a short recording at the address, for a link typed into the editor to lead somewhere. */
export const serveClip = (page: Page, link = 'https://example.com/song.mp3') => page.route(link, (route) => route.fulfill({ body: wav(1), contentType: 'audio/wav' }));

export const removeClip = (page: Page) => page.getByRole('button', { name: 'Remove clip' }).click();
