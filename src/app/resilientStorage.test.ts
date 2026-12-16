import { describe, expect, it } from 'vitest';
import { ResilientStorage, isKeyVolatile, resilientStorageFor } from './resilientStorage';

function memoryStorage(options: { failWrites?: boolean } = {}): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { if (options.failWrites) throw new DOMException('full', 'QuotaExceededError'); data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    clear: () => data.clear(),
  } as unknown as Storage;
}

describe('ResilientStorage', () => {
  it('works like the real storage while it works', () => {
    const real = memoryStorage();
    const storage = new ResilientStorage(real);
    storage.setItem('a', '1');
    expect(real.getItem('a')).toBe('1');
    expect(storage.getItem('a')).toBe('1');
    storage.removeItem('a');
    expect(storage.getItem('a')).toBeNull();
  });

  it('keeps values in memory when site data is blocked', () => {
    const storage = new ResilientStorage(null);
    storage.setItem('a', '1');
    expect(storage.getItem('a')).toBe('1');
    expect(storage.length).toBe(1);
    expect(storage.key(0)).toBe('a');
    storage.removeItem('a');
    expect(storage.getItem('a')).toBeNull();
  });

  it('keeps values in memory when the quota is full, and prefers them over older stored ones', () => {
    const real = memoryStorage();
    real.setItem('a', 'old');
    const storage = new ResilientStorage(real);
    const full = new ResilientStorage(memoryStorage({ failWrites: true }));
    full.setItem('b', '2');
    expect(full.getItem('b')).toBe('2');
    Object.assign(real, { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } });
    storage.setItem('a', 'new');
    expect(storage.getItem('a')).toBe('new');
  });

  it('survives a storage that throws on every access', () => {
    const throwing = new Proxy({}, { get() { throw new DOMException('denied', 'SecurityError'); } }) as Storage;
    const storage = new ResilientStorage(throwing);
    expect(storage.getItem('x')).toBeNull();
    storage.setItem('x', '1');
    expect(storage.getItem('x')).toBe('1');
    expect(storage.length).toBe(1);
    expect(() => storage.removeItem('x')).not.toThrow();
  });

  it('exposes keys as properties like the real Storage', () => {
    const storage = resilientStorageFor(memoryStorage());
    storage.setItem('a', '1');
    (storage as unknown as Record<string, string>).b = '2';
    expect(Object.keys(storage).sort()).toEqual(['a', 'b']);
    expect((storage as unknown as Record<string, string>).a).toBe('1');
    delete (storage as unknown as Record<string, string>).a;
    expect(storage.getItem('a')).toBeNull();
    expect(storage.length).toBe(1);
  });

  it('reports a value as volatile only while it is not really stored', () => {
    const full = new ResilientStorage(memoryStorage({ failWrites: true }));
    full.setItem('a', '1');
    expect(isKeyVolatile(full, 'a')).toBe(true);
    expect(isKeyVolatile(resilientStorageFor(null), 'a')).toBe(false);
    const fine = resilientStorageFor(memoryStorage());
    fine.setItem('a', '1');
    expect(isKeyVolatile(fine, 'a')).toBe(false);
    const blocked = resilientStorageFor(null);
    blocked.setItem('a', '1');
    expect(isKeyVolatile(blocked, 'a')).toBe(true);
    expect(isKeyVolatile(memoryStorage(), 'a')).toBe(false);
  });
});
