import type { HostRuntime } from '../app/types';
import type { RoomSnapshot } from '../domain';

// The Host used to rebuild and send every Player's snapshot, re-validate and persist the whole Room, and re-render
// after every single answer, join or heartbeat: with N Players one burst of answers cost O(N^2) encrypted messages.
// These helpers coalesce that work so a burst costs one pass.

/** How long a burst of changes is collected before Players get one fresh snapshot each. */
export const STATE_COALESCE_MS = 120;
export const UI_COALESCE_MS = 80;
export const PERSIST_COALESCE_MS = 500;

export type Coalescer = {
  schedule: () => void;
  /** Runs the work now if it is pending. */
  flush: () => void;
  cancel: () => void;
};

/** Runs `work` once, `delay` ms after the first `schedule()` of a burst. */
export function createCoalescer(work: () => void, delay: number): Coalescer {
  let timer: number | undefined;
  const cancel = () => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
  };
  return {
    schedule: () => {
      if (timer === undefined) timer = window.setTimeout(() => { timer = undefined; work(); }, delay);
    },
    flush: () => {
      if (timer === undefined) return;
      cancel();
      work();
    },
    cancel,
  };
}

export type HostSync = {
  /** Serialized snapshot last delivered to each Player (by player id), so unchanged snapshots are not resent. */
  lastSent: Map<string, string>;
  /** The Room as it was before the oldest not-yet-broadcast change (used to detect team changes). */
  base?: RoomSnapshot;
  ui: Coalescer;
  persist: Coalescer;
  broadcast: Coalescer;
};

const syncs = new WeakMap<HostRuntime, HostSync>();

export function hostSyncFor(runtime: HostRuntime, create: () => HostSync): HostSync {
  let sync = syncs.get(runtime);
  if (!sync) {
    sync = create();
    syncs.set(runtime, sync);
  }
  return sync;
}

export function disposeHostSync(runtime: HostRuntime): void {
  const sync = syncs.get(runtime);
  if (!sync) return;
  sync.ui.cancel();
  sync.persist.cancel();
  sync.broadcast.cancel();
  syncs.delete(runtime);
}

export function flushHostSync(runtime: HostRuntime | null): void {
  const sync = runtime ? syncs.get(runtime) : undefined;
  sync?.persist.flush();
  sync?.ui.flush();
}
