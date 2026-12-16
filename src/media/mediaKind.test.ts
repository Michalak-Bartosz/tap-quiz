import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ } from '../domain';
import { hasCinemaMedia } from './mediaKind';

const base = DEFAULT_DEMO_QUIZ.questions[0];

describe('hasCinemaMedia', () => {
  it('is on for YouTube and video files, off for audio and plain questions', () => {
    expect(hasCinemaMedia({ ...base, audioSourceType: 'youtube', youtubeVideoId: 'abc' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp4' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp3' })).toBe(false);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'base64', audioUrl: 'data:video/webm;base64,AAAA' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'base64', audioUrl: 'data:audio/mpeg;base64,AAAA' })).toBe(false);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'upload', uploadedMediaMimeType: 'video/mp4' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: undefined })).toBe(false);
  });
});
