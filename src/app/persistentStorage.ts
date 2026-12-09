/**
 * Asks the browser not to evict the quiz library under storage pressure (navigator.storage.persist()).
 * Silent by design: no banner, no error when the API is missing or the browser says no. Asked at most once per
 * page load, and only after the library was actually saved (a moment the user caused), because some browsers
 * (Firefox) show a permission prompt for it.
 */
export type StorageInfo = { persisted: boolean | null; usage?: number; quota?: number };

let asked = false;

type StorageLike = Pick<StorageManager, 'persist' | 'persisted'>;
const manager = (): StorageManager | undefined =>
  typeof navigator !== 'undefined' && navigator.storage ? navigator.storage : undefined;

/** Resolves true when storage is (now) persistent, false when not, null when unknown. Never rejects. */
export async function requestPersistentStorage(storage: StorageLike | undefined = manager()): Promise<boolean | null> {
  if (!storage || typeof storage.persist !== 'function') return null;
  if (asked) return storage.persisted ? await storage.persisted().catch(() => null) : null;
  asked = true;
  try {
    if (typeof storage.persisted === 'function' && await storage.persisted()) return true;
    return await storage.persist();
  } catch { return null; }
}

export async function readStorageInfo(storage: StorageManager | undefined = manager()): Promise<StorageInfo> {
  if (!storage) return { persisted: null };
  const persisted = typeof storage.persisted === 'function' ? await storage.persisted().catch(() => null) : null;
  const estimate = typeof storage.estimate === 'function' ? await storage.estimate().catch(() => undefined) : undefined;
  return { persisted, usage: estimate?.usage, quota: estimate?.quota };
}

export function resetPersistentStorageForTests(): void { asked = false; }
