import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { importWithRetry, isChunkLoadError } from './importWithRetry';

describe('isChunkLoadError', () => {
  it('recognises the browsers\' dynamic import failures', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('boom'))).toBe(false);
  });
});

describe('importWithRetry', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', { setTimeout, location: { reload: vi.fn() } }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('returns the first success and retries failures with a backoff', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('net')).mockRejectedValueOnce(new Error('net')).mockResolvedValue('ok');
    const result = importWithRetry(load);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe('ok');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('throws the last error once the retries are used up', async () => {
    const load = vi.fn().mockRejectedValue(new Error('gone'));
    const result = importWithRetry(load, { backoff: [10] });
    const assertion = expect(result).rejects.toThrow('gone');
    await vi.runAllTimersAsync();
    await assertion;
    expect(load).toHaveBeenCalledTimes(2);
  });
});
