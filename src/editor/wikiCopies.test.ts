import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateQuiz } from '../domain';
import { playableCopy, wikiLinks, withPlayableCopies } from './wikiCopies';

const UPLOAD = 'https://upload.wikimedia.org/wikipedia/commons';
const redirect = (name: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${name}`;

/** The wiki's answer for one file. */
const wiki = (info: object | null) => vi.fn(async () => new Response(JSON.stringify({ query: { pages: [info ? { videoinfo: [info] } : { missing: true }] } })));

afterEach(() => vi.unstubAllGlobals());

describe('the copy a wiki offers for a file', () => {
  it('replaces the redirect to a film with one that plays, and keeps any other link without asking', async () => {
    const copy = `${UPLOAD}/transcoded/a/a1/Film.ogv/Film.ogv.480p.vp9.webm`;
    const fetch = wiki({ url: `${UPLOAD}/a/a1/Film.ogv`, mime: 'application/ogg', derivatives: [{ src: copy, type: 'video/webm; codecs="vp9"', height: 480 }] });
    vi.stubGlobal('fetch', fetch);
    for (const link of ['https://example.com/a.ogv', `${redirect('Map.jpg')}?width=300`, `${UPLOAD}/a/a1/Film.ogv`]) {
      expect(await playableCopy(link)).toBe(link);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(await playableCopy(redirect('Film.ogv'))).toBe(copy);
    expect(await playableCopy(redirect('Film.ogv'))).toBe(copy);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the link when the wiki cannot say, and asks again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await playableCopy(redirect('Later.ogg'))).toBe(redirect('Later.ogg'));
    vi.stubGlobal('fetch', wiki({ url: `${UPLOAD}/b/b1/Later.ogg`, mime: 'application/ogg' }));
    expect(await playableCopy(redirect('Later.ogg'))).toBe(`${UPLOAD}/b/b1/Later.ogg`);
    vi.stubGlobal('fetch', wiki(null));
    expect(await playableCopy(redirect('Gone.ogg'))).toBe(redirect('Gone.ogg'));
  });

  it('is looked for behind the redirects and file pages left in a question', () => {
    const question = validateQuiz({ title: 'T', language: 'en', questions: [{ id: 'q1', text: 'What is it?', options: ['a', 'b'], correctOptionIndex: 0 }] }).quiz!.questions[0];
    expect(wikiLinks({ ...question, audioSourceType: 'url', audioUrl: redirect('Film.ogv'), imageUrl: 'https://commons.wikimedia.org/wiki/File:Pic.jpg' }))
      .toEqual([{ id: 'q1', key: 'audioUrl', url: redirect('Film.ogv'), file: redirect('Film.ogv') },
        { id: 'q1', key: 'imageUrl', url: 'https://commons.wikimedia.org/wiki/File:Pic.jpg', file: redirect('Pic.jpg') }]);
    expect(wikiLinks({ ...question, audioSourceType: 'url', audioUrl: 'https://example.com/a.ogv', imageUrl: `${UPLOAD}/a/a1/Pic.jpg` })).toEqual([]);
  });

  it('takes the track behind a SoundCloud short link, and keeps a link SoundCloud cannot tell about', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const track = 'https://api.soundcloud.com/tracks/123';
    const quiz = validateQuiz({ title: 'T', language: 'en', questions: [
      { id: 'q1', text: 'Name it', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'url', audioUrl: 'https://on.soundcloud.com/AbC123' },
    ] }).quiz!;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ html: `<iframe src="https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}"></iframe>` }))));
    const [found] = await withPlayableCopies([quiz]);
    expect(found.questions[0]).toMatchObject({ audioSourceType: 'soundcloud', audioUrl: track });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const [kept] = await withPlayableCopies([quiz]);
    expect(kept.questions[0]).toEqual(quiz.questions[0]);
  });

  it('is put into the recording and the picture of a quiz', async () => {
    vi.stubGlobal('fetch', wiki({ url: `${UPLOAD}/c/c1/Pic.jpg`, thumburl: `${UPLOAD}/thumb/c/c1/Pic.jpg/1280px-Pic.jpg`, mime: 'image/jpeg' }));
    const quiz = validateQuiz({ title: 'T', language: 'en', questions: [
      { id: 'q1', text: 'What is it?', options: ['a', 'b'], correctOptionIndex: 0, imageUrl: redirect('Pic.jpg'), imageAlt: 'x' },
    ] }).quiz!;
    const [copied] = await withPlayableCopies([quiz]);
    expect(copied.questions[0]).toEqual({ ...quiz.questions[0], imageUrl: `${UPLOAD}/thumb/c/c1/Pic.jpg/1280px-Pic.jpg` });
  });
});
