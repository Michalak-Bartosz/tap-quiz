const RETRY_DELAYS_MS = [1_000, 2_000, 4_000] as const;
export const PEER_RATE_LIMIT_FALLBACK_MS = 2_644_000;

export function nextReconnectRetry(retriesUsed: number): { retriesUsed: number; delayMs: number } | null {
  if (!Number.isInteger(retriesUsed) || retriesUsed < 0 || retriesUsed > RETRY_DELAYS_MS.length) {
    throw new RangeError('Reconnect retry count is out of range.');
  }
  if (retriesUsed === RETRY_DELAYS_MS.length) return null;
  return {
    retriesUsed: retriesUsed + 1,
    delayMs: RETRY_DELAYS_MS[retriesUsed],
  };
}

export function shouldClearPlayerSessionForRejection(errorCode: string, retryable = false): boolean {
  return !retryable && (errorCode === 'SESSION_NOT_FOUND' || errorCode === 'ROOM_NOT_FOUND');
}

export function roomErrorForPeerError(errorType: string): 'ROOM_NOT_FOUND' | null {
  return errorType === 'peer-unavailable' ? 'ROOM_NOT_FOUND' : null;
}

export function rateLimitRetryDelayMs(
  status: number,
  retryAfter: string | null,
  now = Date.now(),
): number | null {
  if (status !== 429) return null;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt) && retryAt > now) return retryAt - now;
  }
  return PEER_RATE_LIMIT_FALLBACK_MS;
}
