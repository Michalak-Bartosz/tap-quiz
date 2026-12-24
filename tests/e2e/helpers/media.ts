import { deflateSync } from 'node:zlib';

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
