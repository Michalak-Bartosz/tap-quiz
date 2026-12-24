/**
 * How far the Host's clock is ahead of this phone's. The Host stamps its time on what it sends, and a sample is that time
 * minus the time of arrival: the true difference less the trip. A message that waited (a locked or backgrounded phone
 * handles everything it missed at once) can only read lower, so the highest of the recent samples is the closest one.
 */
export type ClockSample = { at: number; offset: number };

/** Messages handled within this time of each other count as one sample, so a burst cannot push the good ones out. */
const BURST_MS = 1000;
/** How many samples are remembered: the age at which a changed clock (either end) is fully forgotten. */
const KEPT_SAMPLES = 6;

export function addClockSample(samples: readonly ClockSample[], hostTime: number, now: number): ClockSample[] {
  const offset = hostTime - now;
  const last = samples[samples.length - 1];
  if (last && Math.abs(now - last.at) < BURST_MS) return [...samples.slice(0, -1), { at: last.at, offset: Math.max(last.offset, offset) }];
  return [...samples, { at: now, offset }].slice(-KEPT_SAMPLES);
}

export function clockOffsetOf(samples: readonly ClockSample[]): number {
  return samples.length === 0 ? 0 : Math.max(...samples.map((sample) => sample.offset));
}
