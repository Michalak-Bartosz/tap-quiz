import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ } from '../domain';
import { hasCinemaMedia, hasStageMedia, startsInCinema } from './mediaKind';

const base = DEFAULT_DEMO_QUIZ.questions[0];

describe('hasCinemaMedia', () => {
  it('is on for YouTube and video files, off for audio and plain questions', () => {
    expect(hasCinemaMedia({ ...base, audioSourceType: 'youtube', youtubeVideoId: 'abc' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp4' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp3' })).toBe(false);
    for (const film of ['a.mov', 'a.MOV?x=1', 'a.m4v', 'a.ogv#t=2']) expect(hasCinemaMedia({ ...base, audioSourceType: 'url', audioUrl: `https://x.test/${film}` })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'base64', audioUrl: 'data:video/webm;base64,AAAA' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'base64', audioUrl: 'data:audio/mpeg;base64,AAAA' })).toBe(false);
    expect(hasCinemaMedia({ ...base, audioSourceType: 'upload', uploadedMediaMimeType: 'video/mp4' })).toBe(true);
    expect(hasCinemaMedia({ ...base, audioSourceType: undefined })).toBe(false);
  });
});

describe('startsInCinema', () => {
  const youtube = { ...base, audioSourceType: 'youtube' as const, youtubeVideoId: 'abc' };
  const picture = { ...base, imageUrl: 'https://x.test/a.jpg' };

  it('by itself only takes the stage for a film', () => {
    expect(startsInCinema(youtube)).toBe(true);
    expect(startsInCinema({ ...youtube, youtubeMode: 'video' })).toBe(true);
    expect(startsInCinema({ ...youtube, youtubeMode: 'audio' })).toBe(false);
    expect(startsInCinema({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp4' })).toBe(true);
    expect(startsInCinema({ ...base, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp3' })).toBe(false);
    expect(startsInCinema(picture)).toBe(false);
  });

  it('follows the author either way', () => {
    expect(startsInCinema({ ...picture, autoCinema: true })).toBe(true);
    expect(startsInCinema({ ...youtube, autoCinema: false })).toBe(false);
  });

  it('has something to show for a picture or a clip with a picture', () => {
    expect(hasStageMedia(picture)).toBe(true);
    expect(hasStageMedia(youtube)).toBe(true);
    expect(hasStageMedia({ ...base, imageUrl: undefined, audioSourceType: 'url', audioUrl: 'https://x.test/a.mp3' })).toBe(false);
  });
});
