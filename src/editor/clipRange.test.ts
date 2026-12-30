import { describe, expect, it } from 'vitest';
import { movedRange, shownRange, withClipRange } from './clipRange';
import type { Question } from '../domain';

const question = (clip: Partial<Question>) => ({ audioStartSec: 3, ...clip }) as Question;

describe('shownRange', () => {
  it('draws a clip with no end up to the end of the recording', () => {
    expect(shownRange(3, undefined, 27.46)).toEqual({ start: 3, end: 27.4 });
  });

  it('keeps the fragment on the recording', () => {
    expect(shownRange(0, 8, 4)).toEqual({ start: 0, end: 4 });
    expect(shownRange(90, 95, 30)).toEqual({ start: 29.5, end: 30 });
  });

  it('takes the whole of a recording shorter than the shortest fragment', () => {
    expect(shownRange(0, undefined, 0.1)).toEqual({ start: 0, end: 0.1 });
  });
});

describe('movedRange', () => {
  const range = { start: 5, end: 13 };

  it('moves one handle and stops it short of the other', () => {
    expect(movedRange(range, 'start', 7.24, 30)).toEqual({ start: 7.2, end: 13 });
    expect(movedRange(range, 'start', 20, 30)).toEqual({ start: 12.5, end: 13 });
    expect(movedRange(range, 'end', 2, 30)).toEqual({ start: 5, end: 5.5 });
    expect(movedRange(range, 'end', 99, 30)).toEqual({ start: 5, end: 30 });
  });

  it('moves the whole fragment without changing its length', () => {
    expect(movedRange(range, 'move', 10, 30)).toEqual({ start: 10, end: 18 });
    expect(movedRange(range, 'move', 99, 30)).toEqual({ start: 22, end: 30 });
    expect(movedRange(range, 'move', -4, 30)).toEqual({ start: 0, end: 8 });
  });
});

describe('withClipRange', () => {
  it('gives a moved handle a fixed end in place of the length', () => {
    expect(withClipRange(question({ audioDurationSec: 8 }), 'start', { start: 5, end: 11 })).toMatchObject({ audioStartSec: 5, audioEndSec: 11, audioDurationSec: undefined });
  });

  it('keeps the length of a fragment moved as a whole', () => {
    expect(withClipRange(question({ audioDurationSec: 8 }), 'move', { start: 10, end: 18 })).toMatchObject({ audioStartSec: 10, audioDurationSec: 8 });
    expect(withClipRange(question({ audioEndSec: 11 }), 'move', { start: 10, end: 18 })).toMatchObject({ audioStartSec: 10, audioEndSec: 18 });
  });

  it('leaves a clip with no end open until its end handle is moved', () => {
    expect(withClipRange(question({}), 'start', { start: 5, end: 30 }).audioEndSec).toBeUndefined();
    expect(withClipRange(question({}), 'end', { start: 3, end: 30 }).audioEndSec).toBe(30);
  });
});
