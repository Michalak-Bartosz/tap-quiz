import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasCamera } from './camera';

const withDevices = (kinds: string[]) => vi.stubGlobal('navigator', {
  mediaDevices: { getUserMedia: vi.fn(), enumerateDevices: async () => kinds.map((kind) => ({ kind })) },
});

describe('hasCamera', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('finds a video input among the devices', async () => {
    withDevices(['audioinput', 'videoinput']);
    expect(await hasCamera()).toBe(true);
  });

  it('is false with microphones and speakers only', async () => {
    withDevices(['audioinput', 'audiooutput']);
    expect(await hasCamera()).toBe(false);
  });

  it('is false where the browser gives no access to devices', async () => {
    vi.stubGlobal('navigator', {});
    expect(await hasCamera()).toBe(false);
  });

  it('is false when listing the devices fails', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(), enumerateDevices: () => Promise.reject(new Error('blocked')) } });
    expect(await hasCamera()).toBe(false);
  });
});
