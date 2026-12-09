import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readStorageInfo, requestPersistentStorage, resetPersistentStorageForTests } from './persistentStorage';

beforeEach(() => resetPersistentStorageForTests());

describe('requestPersistentStorage', () => {
  it('returns null without the API', async () => {
    expect(await requestPersistentStorage(undefined)).toBeNull();
    expect(await requestPersistentStorage({} as never)).toBeNull();
  });
  it('asks once and reports the answer', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    const persisted = vi.fn().mockResolvedValue(false);
    expect(await requestPersistentStorage({ persist, persisted })).toBe(true);
    await requestPersistentStorage({ persist, persisted });
    expect(persist).toHaveBeenCalledTimes(1);
  });
  it('does not ask when already persistent', async () => {
    const persist = vi.fn();
    expect(await requestPersistentStorage({ persist, persisted: vi.fn().mockResolvedValue(true) })).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });
  it('handles denial and exceptions quietly', async () => {
    const denied = { persist: vi.fn().mockResolvedValue(false), persisted: vi.fn().mockResolvedValue(false) };
    expect(await requestPersistentStorage(denied)).toBe(false);
    resetPersistentStorageForTests();
    const broken = { persist: vi.fn().mockRejectedValue(new Error('x')), persisted: vi.fn().mockResolvedValue(false) };
    expect(await requestPersistentStorage(broken)).toBeNull();
  });
});

describe('readStorageInfo', () => {
  it('combines persisted and estimate, tolerating gaps', async () => {
    const info = await readStorageInfo({ persisted: async () => true, estimate: async () => ({ usage: 10, quota: 100 }) } as never);
    expect(info).toEqual({ persisted: true, usage: 10, quota: 100 });
    expect(await readStorageInfo(undefined)).toEqual({ persisted: null });
  });
});
