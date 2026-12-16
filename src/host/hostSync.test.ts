import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCoalescer, disposeHostSync, flushHostSync, hostSyncFor, type HostSync } from './hostSync';
import type { HostRuntime } from '../app/types';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createCoalescer', () => {
  it('runs a burst of schedules once after the delay', () => {
    const work = vi.fn();
    const coalescer = createCoalescer(work, 100);
    coalescer.schedule(); coalescer.schedule(); coalescer.schedule();
    vi.advanceTimersByTime(99);
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it('starts a new burst after the previous one ran', () => {
    const work = vi.fn();
    const coalescer = createCoalescer(work, 50);
    coalescer.schedule(); vi.advanceTimersByTime(50);
    coalescer.schedule(); vi.advanceTimersByTime(50);
    expect(work).toHaveBeenCalledTimes(2);
  });
  it('flush runs pending work immediately and only once', () => {
    const work = vi.fn();
    const coalescer = createCoalescer(work, 100);
    coalescer.schedule();
    coalescer.flush();
    vi.advanceTimersByTime(500);
    expect(work).toHaveBeenCalledTimes(1);
  });
  it('flush does nothing when nothing is pending', () => {
    const work = vi.fn();
    createCoalescer(work, 100).flush();
    expect(work).not.toHaveBeenCalled();
  });
  it('cancel drops pending work', () => {
    const work = vi.fn();
    const coalescer = createCoalescer(work, 100);
    coalescer.schedule();
    coalescer.cancel();
    vi.advanceTimersByTime(500);
    expect(work).not.toHaveBeenCalled();
  });
});

describe('host sync registry', () => {
  const makeSync = (): HostSync => ({
    lastSent: new Map(),
    ui: createCoalescer(vi.fn(), 10),
    persist: createCoalescer(vi.fn(), 10),
    broadcast: createCoalescer(vi.fn(), 10),
  });
  it('creates a sync once per runtime', () => {
    const runtime = {} as HostRuntime;
    const create = vi.fn(makeSync);
    expect(hostSyncFor(runtime, create)).toBe(hostSyncFor(runtime, create));
    expect(create).toHaveBeenCalledTimes(1);
    expect(hostSyncFor({} as HostRuntime, create)).not.toBe(hostSyncFor(runtime, create));
  });
  it('flushes persistence and UI but not the broadcast', () => {
    const runtime = {} as HostRuntime;
    const flushes = { ui: vi.fn(), persist: vi.fn(), broadcast: vi.fn() };
    hostSyncFor(runtime, () => ({
      ...makeSync(),
      ui: { schedule: vi.fn(), flush: flushes.ui, cancel: vi.fn() },
      persist: { schedule: vi.fn(), flush: flushes.persist, cancel: vi.fn() },
      broadcast: { schedule: vi.fn(), flush: flushes.broadcast, cancel: vi.fn() },
    }));
    flushHostSync(runtime);
    expect(flushes.ui).toHaveBeenCalled();
    expect(flushes.persist).toHaveBeenCalled();
    expect(flushes.broadcast).not.toHaveBeenCalled();
    expect(() => flushHostSync(null)).not.toThrow();
  });
  it('dispose cancels all timers and forgets the runtime', () => {
    const runtime = {} as HostRuntime;
    const cancels = [vi.fn(), vi.fn(), vi.fn()];
    hostSyncFor(runtime, () => ({
      ...makeSync(),
      ui: { schedule: vi.fn(), flush: vi.fn(), cancel: cancels[0] },
      persist: { schedule: vi.fn(), flush: vi.fn(), cancel: cancels[1] },
      broadcast: { schedule: vi.fn(), flush: vi.fn(), cancel: cancels[2] },
    }));
    disposeHostSync(runtime);
    for (const cancel of cancels) expect(cancel).toHaveBeenCalled();
    const create = vi.fn(makeSync);
    hostSyncFor(runtime, create);
    expect(create).toHaveBeenCalledTimes(1);
    expect(() => disposeHostSync({} as HostRuntime)).not.toThrow();
  });
});
