import { afterEach, describe, expect, it, vi } from 'vitest';
import { findWikimediaFile, wikimediaFile } from './wikimedia';

const BASE = 'https://upload.wikimedia.org/wikipedia/commons';

afterEach(() => vi.unstubAllGlobals());

describe('the copy of a Wikimedia file that goes into the quiz', () => {
  it('takes a picture at screen width, and a GIF as it is', () => {
    const info = { url: `${BASE}/a.png?utm_source=x`, thumburl: `${BASE}/thumb/a.png/1280px-a.png?utm_content=y`, mime: 'image/png' };
    expect(wikimediaFile(info)).toEqual({ kind: 'image', url: `${BASE}/thumb/a.png/1280px-a.png` });
    expect(wikimediaFile({ ...info, mime: 'image/gif' })).toEqual({ kind: 'image', url: `${BASE}/a.png` });
  });

  it('takes the MP3 copy of a recording, so it plays in every browser', () => {
    expect(wikimediaFile({ url: `${BASE}/a.ogg`, mime: 'application/ogg', derivatives: [{ src: `${BASE}/transcoded/a.ogg/a.ogg.mp3`, type: 'audio/mpeg', height: 0 }] }))
      .toEqual({ kind: 'clip', url: `${BASE}/transcoded/a.ogg/a.ogg.mp3` });
    expect(wikimediaFile({ url: `${BASE}/a.mp3`, mime: 'audio/mpeg' })).toEqual({ kind: 'clip', url: `${BASE}/a.mp3` });
  });

  it('takes a film no taller than 720p, or the original when there is none', () => {
    const copy = (height: number) => ({ src: `${BASE}/transcoded/f.ogv/${height}.webm`, type: 'video/webm; codecs="vp9"', height });
    expect(wikimediaFile({ url: `${BASE}/f.ogv`, mime: 'application/ogg', derivatives: [copy(240), copy(720), copy(1080)] }))
      .toEqual({ kind: 'clip', url: `${BASE}/transcoded/f.ogv/720.webm` });
    expect(wikimediaFile({ url: `${BASE}/f.webm`, mime: 'video/webm' })).toEqual({ kind: 'clip', url: `${BASE}/f.webm` });
  });
});

describe('asking the wiki', () => {
  const answer = (body: unknown, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => body })));

  it('asks the wiki of the link and reads the file', async () => {
    answer({ query: { pages: [{ videoinfo: [{ url: `${BASE}/a.mp3`, mime: 'audio/mpeg' }] }] } });
    expect(await findWikimediaFile('pl.wikipedia.org', 'Plik:a.mp3')).toEqual({ kind: 'clip', url: `${BASE}/a.mp3` });
    const asked = new URL(vi.mocked(fetch).mock.calls[0][0] as string);
    expect([asked.host, asked.searchParams.get('titles'), asked.searchParams.get('origin')]).toEqual(['pl.wikipedia.org', 'Plik:a.mp3', '*']);
  });

  it('tells a missing file from a wiki that cannot be asked', async () => {
    answer({ query: { pages: [{ missing: true }] } });
    expect(await findWikimediaFile('commons.wikimedia.org', 'File:no.jpg')).toBe('missing');
    answer('', false);
    expect(await findWikimediaFile('commons.wikimedia.org', 'File:a.jpg')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await findWikimediaFile('commons.wikimedia.org', 'File:a.jpg')).toBeNull();
  });
});
