import { describe, expect, it } from 'vitest';
import { demoQuiz } from './domain';
import { hasCinemaMedia } from './mediaKind';

const base = demoQuiz.questions[0];

describe('hasCinemaMedia', () => {
  it('is on for YouTube and video files, off for audio and plain questions', () => {
    expect(hasCinemaMedia({ ...base, audioSourceType: 'youtube', youtubeVideoId: 'abc' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp4' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp3' })).toBe(false);
    expect(hasCinemaMedia({ ...base, audioSourceType: undefined })).toBe(false);
  });
});
