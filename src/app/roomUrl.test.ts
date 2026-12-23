import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { clearRoomAccessFromUrl, getRoomUrl, parseRoomAccessCode, readRoomInviteInfo } from './roomUrl';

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
  it('tells a judge link from an invitation', () => {
    expect(parseRoomAccessCode(`https://x.test/?join=${id}&judge=secret%2B1#key=${key}`)).toMatchObject({ roomId: id, key, judge: 'secret+1' });
    expect(parseRoomAccessCode(`https://x.test/?join=${id}#key=${key}`)).not.toHaveProperty('judge');
  });
  it('rejects the short room id and garbage', () => {
    expect(parseRoomAccessCode('550e8400')).toBeNull();
    expect(parseRoomAccessCode('hello')).toBeNull();
    expect(parseRoomAccessCode('https://x.test/?join=nope')).toBeNull();
  });
});

describe('room links', () => {
  const key = 'k'.repeat(43);
  const id = '123e4567-e89b-42d3-a456-426614174000';
  afterEach(() => vi.unstubAllGlobals());
  const stubLocation = (href: string) => {
    const url = new URL(href);
    const replaceState = vi.fn();
    vi.stubGlobal('window', { location: url, history: { replaceState } });
    return { replaceState };
  };

  it('builds a link with the key and invite details in the fragment only', () => {
    stubLocation('https://example.test/tap-quiz/?x=1#old');
    const link = getRoomUrl(id, key, { title: 'Quiz', teamMode: true });
    expect(link).toBe(`https://example.test/tap-quiz/?join=${id}#key=${key}&title=Quiz&mode=teams`);
    expect(parseRoomAccessCode(link)).toEqual({ roomId: id, key, info: { title: 'Quiz', teamMode: true } });
  });

  it('omits the fragment when there is nothing to put in it, and truncates a long title', () => {
    stubLocation('https://example.test/tap-quiz/');
    expect(getRoomUrl(id, '')).toBe(`https://example.test/tap-quiz/?join=${id}`);
    expect(readRoomInviteInfo(new URL(getRoomUrl(id, '', { title: 'x'.repeat(200) })).hash).title).toHaveLength(80);
    expect(getRoomUrl(id, '', { teamMode: false })).toContain('mode=solo');
  });

  it('drops the room and key from the address bar', () => {
    const { replaceState } = stubLocation(`https://example.test/tap-quiz/?join=${id}&lang=pl#key=${key}`);
    clearRoomAccessFromUrl();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/tap-quiz/?lang=pl');
  });

  it('leaves an address without room details alone', () => {
    const { replaceState } = stubLocation('https://example.test/tap-quiz/?lang=pl');
    clearRoomAccessFromUrl();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
