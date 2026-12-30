import { useEffect, useState } from 'react';
import { hasCamera } from './camera';

/** `hasCamera`, kept current while a camera is plugged in or removed. False until the browser has answered. */
export function useHasCamera(): boolean {
  const [present, setPresent] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () => void hasCamera().then((found) => { if (live) setPresent(found); });
    check();
    const media = navigator.mediaDevices;
    media?.addEventListener?.('devicechange', check);
    return () => {
      live = false;
      media?.removeEventListener?.('devicechange', check);
    };
  }, []);
  return present;
}
