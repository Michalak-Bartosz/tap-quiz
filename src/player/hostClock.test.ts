import { describe, expect, it } from 'vitest';
import { addClockSample, clockOffsetOf, type ClockSample } from './hostClock';

/** Feeds `[hostTime, arrivedAt]` pairs and reads the offset after each. */
const offsets = (messages: Array<[number, number]>, start: ClockSample[] = []) => {
  let samples = start;
  return messages.map(([hostTime, now]) => {
    samples = addClockSample(samples, hostTime, now);
    return clockOffsetOf(samples);
  });
};

describe('the Host clock as a phone sees it', () => {
  it('takes the first message as it is and prefers the one that travelled fastest', () => {
    expect(offsets([[61_000, 1_000], [65_900, 6_000], [71_000, 11_000]])).toEqual([60_000, 60_000, 60_000]);
  });
  it('is not moved by the backlog a locked phone handles at once', () => {
    // Pings sent every 5 s while the phone slept, all handled when it woke at 40 s.
    const before: Array<[number, number]> = [[5_000, 5_050], [10_000, 10_050]];
    const backlog = [15_000, 20_000, 25_000, 30_000, 35_000].map((sent, index): [number, number] => [sent, 40_000 + index * 5]);
    expect(offsets([...before, ...backlog]).slice(-1)[0]).toBe(-50);
  });
  it('follows a clock that was changed, once the old samples are forgotten', () => {
    // The phone's clock jumps two minutes ahead: its samples read lower from then on.
    const jumped = Array.from({ length: 6 }, (_, index): [number, number] => [10_000 + index * 5_000, 130_000 + index * 5_000]);
    expect(offsets([[5_000, 5_000], ...jumped]).slice(-1)[0]).toBe(-120_000);
    // And back: a sample that reads higher counts at once.
    expect(offsets([[5_000, 125_000], [10_000, 10_000]]).slice(-1)[0]).toBe(0);
  });
});
