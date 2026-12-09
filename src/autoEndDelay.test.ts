import { describe, expect, it } from 'vitest';
import { AUTO_END_DELAY_MS, autoEndDelayMs } from './roomSnapshots';

describe('autoEndDelayMs', () => {
  it('waits the full pause when there is plenty of time', () => {
    expect(autoEndDelayMs(1000, 60_000)).toBe(AUTO_END_DELAY_MS);
  });
  it('never waits past the question deadline', () => {
    expect(autoEndDelayMs(1000, 1500)).toBe(500);
    expect(autoEndDelayMs(1000, 900)).toBe(0);
  });
  it('uses the full pause when the answer window has no deadline yet', () => {
    expect(autoEndDelayMs(1000, undefined)).toBe(AUTO_END_DELAY_MS);
  });
});
