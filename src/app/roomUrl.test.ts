import { describe, expect, it } from 'vitest';
import { parseRoomAccessCode } from './roomUrl';

import { beforeAll } from 'vitest';
beforeAll(() => { (globalThis as { window?: unknown }).window = { location: { origin: 'https://x.test' } }; });

const id = '550e8400-e29b-41d4-a716-446655440000';
const key = 'A'.repeat(43);

describe('parseRoomAccessCode', () => {
  it('parses a full invitation link', () => {
    expect(parseRoomAccessCode(`https://x.test/tap-quiz/?join=${id}#key=${key}`)).toMatchObject({ roomId: id, key });
  });
  it('finds the link inside a pasted message', () => {
    expect(parseRoomAccessCode(`Join us! https://x.test/?join=${id}#key=${key} bring a phone`)).toMatchObject({ roomId: id, key });
  });
  it('rejects the short room id and garbage', () => {
    expect(parseRoomAccessCode('550e8400')).toBeNull();
    expect(parseRoomAccessCode('hello')).toBeNull();
    expect(parseRoomAccessCode('https://x.test/?join=nope')).toBeNull();
  });
});
