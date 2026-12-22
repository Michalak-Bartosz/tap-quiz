import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertOnline,
  nextReconnectRetry,
  QUICK_RETRY_COUNT,
  SLOW_RETRY_MS,
  roomErrorForPeerError,
  shouldClearPlayerSessionForRejection,
} from './reconnect';

describe('player reconnect retry policy', () => {
  it('schedules three bounded retries and then exhausts', () => {
    const retries: Array<{ retriesUsed: number; delayMs: number }> = [];
    let retriesUsed = 0;
    for (;;) {
      const retry = nextReconnectRetry(retriesUsed);
      if (!retry) break;
      retries.push(retry);
      retriesUsed = retry.retriesUsed;
    }
    expect(retries).toEqual([
      { retriesUsed: 1, delayMs: 1_000 },
      { retriesUsed: 2, delayMs: 2_000 },
      { retriesUsed: 3, delayMs: 4_000 },
    ]);
    expect(nextReconnectRetry(retriesUsed)).toBeNull();
    expect(() => nextReconnectRetry(-1)).toThrow(RangeError);
  });

  it('keeps the slow retry well above the quick ones', () => {
    expect(QUICK_RETRY_COUNT).toBe(3);
    expect(SLOW_RETRY_MS).toBeGreaterThan(4_000);
  });

  it('clears only permanently invalidated player sessions', () => {
    expect(shouldClearPlayerSessionForRejection('SESSION_NOT_FOUND')).toBe(true);
    expect(shouldClearPlayerSessionForRejection('ROOM_NOT_FOUND')).toBe(true);
    expect(shouldClearPlayerSessionForRejection('SESSION_NOT_FOUND', true)).toBe(false);
    expect(shouldClearPlayerSessionForRejection('HANDSHAKE_TIMEOUT')).toBe(false);
  });

  it('treats a peer-unavailable error as a missing Room', () => {
    expect(roomErrorForPeerError('peer-unavailable')).toBe('ROOM_NOT_FOUND');
    expect(roomErrorForPeerError('network')).toBeNull();
  });
});

describe('assertOnline', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('throws an offline peer error only when the browser reports no network', () => {
    vi.stubGlobal('navigator', { onLine: true });
    expect(() => assertOnline()).not.toThrow();
    vi.stubGlobal('navigator', { onLine: false });
    expect(() => assertOnline()).toThrow(expect.objectContaining({ type: 'offline' }));
  });
});
