import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateQuiz } from '../domain';
import { checkVideo } from '../media/youtubeCheck';
import { checkMediaLinks, mediaFixRequest, mediaLinks, numberInReply, silentQuestions, type MediaResult } from './checkMedia';

const question = { text: 'Name it', options: ['a', 'b'], correctOptionIndex: 0 };
const quiz = validateQuiz({ title: 'T', language: 'en', questions: [
  { id: 'q1', ...question, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ' },
  { id: 'q2', ...question },
  { id: 'q3', ...question, imageUrl: 'https://example.com/a.png', audioSourceType: 'youtube', youtubeVideoId: 'aaaaaaaaaaa' },
] }).quiz!;

const answer = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe('links of a pasted quiz', () => {
  it('lists them by question', () => {
    expect(mediaLinks([quiz]).map(({ question: number, kind }) => [number, kind])).toEqual([[1, 'youtube'], [3, 'youtube'], [3, 'image']]);
  });
  it('asks SoundCloud about its short link, which the reply keeps as a plain one', () => {
    const linked = { ...quiz, questions: [{ ...quiz.questions[1], audioSourceType: 'url' as const, audioUrl: 'https://on.soundcloud.com/AbC123' }] };
    expect(mediaLinks([linked]).map(({ kind, link }) => [kind, link])).toEqual([['soundcloud', 'https://on.soundcloud.com/AbC123']]);
  });
  it('reads what YouTube says about a video', async () => {
    vi.stubGlobal('fetch', answer(200, { title: 'Song' }));
    expect(await checkVideo('dQw4w9WgXcQ')).toEqual({ state: 'ok', title: 'Song' });
    for (const [status, state] of [[400, 'missing'], [404, 'missing'], [401, 'blocked'], [403, 'blocked'], [500, 'unknown']] as const) {
      vi.stubGlobal('fetch', answer(status));
      expect(await checkVideo('dQw4w9WgXcQ')).toEqual({ state });
    }
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await checkVideo('dQw4w9WgXcQ')).toEqual({ state: 'unknown' });
  });
  it('reports each video and stops when cancelled', async () => {
    vi.stubGlobal('fetch', answer(400));
    const videos = mediaLinks([quiz]).filter((link) => link.kind === 'youtube');
    const results: Record<string, MediaResult> = {};
    await checkMediaLinks(videos, (key, result) => { results[key] = result; }, () => false);
    expect(Object.keys(results)).toEqual(videos.map((link) => link.key));
    const none = vi.fn();
    await checkMediaLinks(videos, none, () => true);
    expect(none).not.toHaveBeenCalled();
  });
  it('counts the questions left out before one, so it keeps its number in the reply', () => {
    expect([1, 2, 3].map((number) => numberInReply(number, [1, 3]))).toEqual([2, 4, 5]);
    expect(numberInReply(2, [])).toBe(2);
  });

  it('names the questions of a music quiz that play nothing', () => {
    expect(silentQuestions([quiz])).toEqual([]);
    const silent = silentQuestions([{ ...quiz, suggestedRules: 'MELODY' }]);
    expect(silent.map((item) => [item.question, item.questionId])).toEqual([[2, 'q2']]);
    expect(silentQuestions([{ ...quiz, icon: 'music' }])).toHaveLength(1);
    expect(mediaFixRequest([], silent, 'https://x/')).toContain('question q2 ("Name it"): no recording');
  });
  it('asks the assistant to replace what does not work, by question id', () => {
    const [first] = mediaLinks([quiz]);
    const request = mediaFixRequest([{ ...first, state: 'missing' }], [], 'https://x/');
    expect(request).toContain('question q1 ("Name it"): youtubeVideoId "dQw4w9WgXcQ" does not exist');
    expect(request).toContain('never from memory');
  });
});

describe('SoundCloud links of a pasted quiz', () => {
  const tracks = validateQuiz({ title: 'T', language: 'en', questions: [
    { id: 's1', ...question, audioSourceType: 'soundcloud', audioUrl: 'https://soundcloud.com/a/b' },
  ] }).quiz!;
  const check = async (fetch: ReturnType<typeof answer>) => {
    vi.stubGlobal('fetch', fetch);
    const results: MediaResult[] = [];
    await checkMediaLinks(mediaLinks([tracks]), (_key, result) => { results.push(result); }, () => false);
    return results[0];
  };

  it('are tried like the videos and listed by what SoundCloud calls them', async () => {
    const player = '<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F5&amp;a=1"></iframe>';
    expect(await check(answer(200, { html: player, title: 'Song by Band' }))).toEqual({ state: 'ok', title: 'Song by Band' });
    expect(await check(answer(404))).toEqual({ state: 'missing' });
    expect(await check(answer(403))).toEqual({ state: 'blocked' });
    expect(await check(answer(503))).toEqual({ state: 'unknown' });
  });

  it('are asked for again by name of their service', () => {
    const [link] = mediaLinks([tracks]);
    expect(mediaFixRequest([{ ...link, state: 'blocked' }], [], 'https://x/')).toContain('audioUrl "https://soundcloud.com/a/b" does not allow playing outside SoundCloud');
  });
});
