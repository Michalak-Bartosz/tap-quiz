/**
 * Web Storage can be missing or refuse writes: blocked site data (Safari/Chrome privacy settings, some in-app browsers
 * that Players open a QR link in) throws on every access, and a full quota throws on every write. The app reads and
 * writes storage in many places, so instead of guarding each one this module puts a forgiving layer in front of
 * `localStorage` and `sessionStorage` once, at start-up. It uses the real storage while that works and keeps whatever it
 * could not store in memory, so the app keeps working for as long as the page stays open (without persistence).
 */

function realStorage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    const storage = window[name];
    // Touching it is what throws when site data is blocked.
    void storage.length;
    return storage;
  } catch {
    return null;
  }
}

export class ResilientStorage implements Storage {
  private readonly memory = new Map<string, string>();

  constructor(private readonly real: Storage | null) {}

  get length(): number {
    return this.keys().length;
  }

  private keys(): string[] {
    const keys = new Set<string>(this.memory.keys());
    try {
      if (this.real) for (let i = 0; i < this.real.length; i += 1) { const key = this.real.key(i); if (key !== null) keys.add(key); }
    } catch { /* the real storage went away: memory only */ }
    return [...keys];
  }

  key(index: number): string | null {
    return this.keys()[index] ?? null;
  }

  getItem(key: string): string | null {
    // A value that could not be written lives in memory and is newer than anything stored before it.
    if (this.memory.has(key)) return this.memory.get(key) ?? null;
    try { return this.real ? this.real.getItem(key) : null; } catch { return null; }
  }

  setItem(key: string, value: string): void {
    const text = String(value);
    try {
      if (!this.real) throw new Error('no storage');
      this.real.setItem(key, text);
      this.memory.delete(key);
    } catch {
      this.memory.set(key, text);
    }
  }

  /** True while the value of `key` lives only in memory: it was written, but will be gone when the page closes. */
  isVolatile(key: string): boolean {
    return this.memory.has(key);
  }

  removeItem(key: string): void {
    this.memory.delete(key);
    try { this.real?.removeItem(key); } catch { /* nothing stored that could be removed */ }
  }

  clear(): void {
    this.memory.clear();
    try { this.real?.clear(); } catch { /* ignore */ }
  }

  [name: string]: unknown;
}

/** Like the real Storage, keys are also properties (`storage.key`, `Object.keys(storage)`, `delete storage.key`). */
export function resilientStorageFor(real: Storage | null): Storage {
  const storage = new ResilientStorage(real);
  return new Proxy(storage, {
    get(target, prop) {
      if (typeof prop === 'symbol' || prop in target) {
        const value = Reflect.get(target, prop, target) as unknown;
        return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
      }
      return target.getItem(prop) ?? undefined;
    },
    set(target, prop, value) {
      if (typeof prop === 'symbol') return false;
      target.setItem(prop, String(value));
      return true;
    },
    deleteProperty(target, prop) {
      if (typeof prop === 'symbol') return false;
      target.removeItem(prop);
      return true;
    },
    has(target, prop) {
      return typeof prop === 'symbol' ? prop in target : prop in target || target.getItem(prop) !== null;
    },
    ownKeys(target) {
      return Array.from({ length: target.length }, (_, index) => target.key(index) as string);
    },
    getOwnPropertyDescriptor(target, prop) {
      if (typeof prop === 'symbol') return undefined;
      const value = target.getItem(prop);
      return value === null ? undefined : { value, enumerable: true, configurable: true, writable: true };
    },
  });
}

/** Whether `key` was accepted by the page but not really stored (blocked or full storage). False for plain storage. */
export function isKeyVolatile(storage: Storage, key: string): boolean {
  const candidate = storage as Partial<Pick<ResilientStorage, 'isVolatile'>>;
  return typeof candidate.isVolatile === 'function' && candidate.isVolatile(key);
}

/** Replaces `window.localStorage` and `window.sessionStorage` with forgiving versions. Safe to call more than once. */
export function installResilientStorage(): void {
  if (typeof window === 'undefined') return;
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      Object.defineProperty(window, name, { configurable: true, enumerable: true, value: resilientStorageFor(realStorage(name)) });
    } catch {
      // A browser that refuses even this keeps its own behaviour.
    }
  }
}
