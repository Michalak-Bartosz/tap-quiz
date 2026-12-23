import { describe, expect, it, vi } from 'vitest';
import { dismissTopOverlay, registerOverlay } from './overlayStack';

describe('overlay stack', () => {
  it('dismisses the newest dialog only and forgets closed ones', () => {
    const first = vi.fn();
    const second = vi.fn();
    const closeFirst = registerOverlay({ dismiss: first });
    const closeSecond = registerOverlay({ dismiss: second });
    expect(dismissTopOverlay()).toBe(true);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
    closeSecond();
    expect(dismissTopOverlay()).toBe(true);
    expect(first).toHaveBeenCalledOnce();
    closeFirst();
    expect(dismissTopOverlay()).toBe(false);
  });
});
