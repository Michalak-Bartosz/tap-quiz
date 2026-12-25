import { afterEach, describe, expect, it, vi } from 'vitest';
import { clipEndOf, clipSecondsOf, eventBelongsToOtherControl, firstMinuteOf, formatClock } from './mediaClip';
import type { Question } from '../domain';

afterEach(() => vi.unstubAllGlobals());

const question = (extra: Partial<Question>) => ({ audioStartSec: 5, ...extra }) as Question;

describe('clipEndOf', () => {
  it('prefers an explicit end', () => {
    expect(clipEndOf(question({ audioEndSec: 20, audioDurationSec: 3 }))).toBe(20);
  });
  it('adds a duration to the start', () => {
    expect(clipEndOf(question({ audioDurationSec: 3 }))).toBe(8);
  });
  it('is undefined when the clip runs to the end of the media', () => {
    expect(clipEndOf(question({}))).toBeUndefined();
  });
});

describe('formatClock', () => {
  it('formats minutes and padded seconds', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9.9)).toBe('0:09');
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(3600)).toBe('60:00');
  });
  it('reads negative and non-finite input as zero', () => {
    for (const value of [-4, Number.NaN, Number.POSITIVE_INFINITY]) expect(formatClock(value)).toBe('0:00');
  });
});

describe('eventBelongsToOtherControl', () => {
  class FakeElement {
    constructor(private readonly selectors: string[]) {}
    closest(selector: string) {
      return this.selectors.some((entry) => selector.split(',').map((part) => part.trim()).includes(entry)) ? this : null;
    }
  }
  const setup = (modalOpen: boolean) => {
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('document', { querySelector: () => (modalOpen ? {} : null) });
  };
  const event = (target: unknown) => ({ target }) as unknown as KeyboardEvent;

  it('leaves text fields and dialogs to themselves', () => {
    setup(false);
    expect(eventBelongsToOtherControl(event(new FakeElement(['input'])), true)).toBe(true);
    expect(eventBelongsToOtherControl(event(new FakeElement(['[role="dialog"]'])), true)).toBe(true);
  });
  it('leaves a slider only the keys that move it', () => {
    setup(false);
    const slider = new FakeElement(['input', 'input[type="range"]']);
    const press = (key: string) => eventBelongsToOtherControl({ target: slider, key } as unknown as KeyboardEvent, false);
    expect(['ArrowLeft', 'ArrowUp', 'Home', 'PageDown'].map(press)).toEqual([true, true, true, true]);
    expect([' ', 'f', 'r', 'm', 'Escape'].map(press)).toEqual([false, false, false, false, false]);
  });
  it('lets the clip handle buttons only when allowed', () => {
    setup(false);
    const button = event(new FakeElement(['button']));
    expect(eventBelongsToOtherControl(button, true)).toBe(false);
    expect(eventBelongsToOtherControl(button, false)).toBe(true);
  });
  it('yields to any open modal', () => {
    setup(true);
    expect(eventBelongsToOtherControl(event(null), true)).toBe(true);
  });
  it('handles a target that is not an element', () => {
    setup(false);
    expect(eventBelongsToOtherControl(event(null), false)).toBe(false);
  });
});

describe('clipSecondsOf', () => {
  const q = { audioStartSec: 5 } as Parameters<typeof clipSecondsOf>[0];
  it('uses the clip end or length, else the media duration, else nothing', () => {
    expect(clipSecondsOf({ ...q, audioEndSec: 15 })).toBe(10);
    expect(clipSecondsOf({ ...q, audioDurationSec: 7 })).toBe(7);
    expect(clipSecondsOf(q, 65)).toBe(60);
    expect(clipSecondsOf(q, Number.NaN)).toBeUndefined();
    expect(clipSecondsOf(q)).toBeUndefined();
  });
});

describe('firstMinuteOf', () => {
  const part = (extra: Partial<Question>) => {
    const { audioStartSec, audioEndSec } = firstMinuteOf(question(extra), 58);
    return [audioStartSec, audioEndSec];
  };
  it('keeps the length and ends at the limit', () => {
    expect(part({ audioStartSec: 90, audioDurationSec: 30 })).toEqual([28, 58]);
    expect(part({ audioStartSec: 90, audioEndSec: 100 })).toEqual([48, 58]);
  });
  it('keeps a start that is early enough', () => {
    expect(part({ audioStartSec: 10, audioDurationSec: 60 })).toEqual([0, 58]);
    expect(part({ audioStartSec: 40, audioDurationSec: 30 })).toEqual([28, 58]);
  });
  it('takes the whole served part for a clip without an end', () => {
    expect(part({ audioStartSec: 90 })).toEqual([0, 58]);
  });
});
