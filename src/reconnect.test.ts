import { describe, expect, it } from 'vitest';
import {
  nextReconnectRetry,
  PEER_RATE_LIMIT_FALLBACK_MS,
  rateLimitRetryDelayMs,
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

  it('clears only permanently invalidated player sessions', () => {
    expect(shouldClearPlayerSessionForRejection('SESSION_NOT_FOUND')).toBe(true);
    expect(shouldClearPlayerSessionForRejection('ROOM_NOT_FOUND')).toBe(true);
    expect(shouldClearPlayerSessionForRejection('SESSION_NOT_FOUND', true)).toBe(false);
    expect(shouldClearPlayerSessionForRejection('HANDSHAKE_TIMEOUT')).toBe(false);
  });

  it('treats a PeerJS peer-unavailable response as a missing Room', () => {
    expect(roomErrorForPeerError('peer-unavailable')).toBe('ROOM_NOT_FOUND');
    expect(roomErrorForPeerError('network')).toBeNull();
  });

  it('uses Retry-After for rate limits and falls back when browsers hide the header', () => {
    const now = Date.UTC(2026, 11, 8);
    expect(rateLimitRetryDelayMs(429, '120', now)).toBe(120_000);
    expect(rateLimitRetryDelayMs(429, new Date(now + 90_000).toUTCString(), now)).toBe(90_000);
    expect(rateLimitRetryDelayMs(429, null, now)).toBe(PEER_RATE_LIMIT_FALLBACK_MS);
    expect(rateLimitRetryDelayMs(200, '120', now)).toBeNull();
  });
});
