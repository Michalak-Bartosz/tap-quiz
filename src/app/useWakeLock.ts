import { useEffect } from 'react';

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockApi = { request: (type: 'screen') => Promise<WakeLockSentinelLike> };

/**
 * Keeps the screen from going dark while `active` is true. The browser drops the lock whenever the tab is hidden,
 * so it is requested again when the tab comes back to the foreground. Silent: no UI, unsupported browsers are ignored.
 */
export function useWakeLock(active: boolean, label = 'screen') {
  useEffect(() => {
    if (!active) return;
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
    if (!wakeLock) return;
    let live = true;
    let sentinel: WakeLockSentinelLike | null = null;
    const request = async () => {
      if (!live || document.visibilityState !== 'visible' || sentinel) return;
      try {
        const granted = await wakeLock.request('screen');
        if (live) sentinel = granted;
        else void granted.release().catch(() => undefined);
      } catch (error) {
        console.warn(`Could not keep the ${label} awake.`, error);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void request();
      else sentinel = null;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void request();
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) void sentinel.release().catch(() => undefined);
    };
  }, [active, label]);
}
