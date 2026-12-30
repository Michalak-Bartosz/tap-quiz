import { useEffect, useState } from 'react';
import { hasCamera } from './camera';

/**
 * `hasCamera`, kept current while a camera is plugged in or removed. False until the browser has answered, and the browser is
 * asked only when `wanted`: WebKit on Linux loses what is typed while it lists the devices.
 */
export function useHasCamera(wanted: boolean): boolean {
  const [present, setPresent] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const check = () => void hasCamera().then((found) => { if (live) setPresent(found); });
    check();
    const media = navigator.mediaDevices;
    media?.addEventListener?.('devicechange', check);
    return () => {
      live = false;
      media?.removeEventListener?.('devicechange', check);
    };
  }, [wanted]);
  return wanted && present;
}
