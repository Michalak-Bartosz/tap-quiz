import { useCallback, useEffect, useRef } from 'react';

/**
 * Runs an action now, or right after the click when a mouse button (or finger) is down.
 * Leaving an empty field shows its error, which pushes the page down. Doing that between press and release
 * moves the control from under the pointer, and the click is lost.
 */
export function useAfterPress(): (action: () => void) => void {
  const pressed = useRef(false);
  const waiting = useRef<(() => void)[]>([]);

  useEffect(() => {
    let timer: number | undefined;
    const press = () => { pressed.current = true; };
    const release = () => {
      pressed.current = false;
      // The click event follows mouseup in the same task, so a new task runs after it.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => waiting.current.splice(0).forEach((action) => action()));
    };
    window.addEventListener('mousedown', press, true);
    // A drag ends without mouseup, and a release outside the window may never arrive.
    const releases = ['mouseup', 'dragend', 'blur'] as const;
    releases.forEach((type) => window.addEventListener(type, release, type !== 'blur'));
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', press, true);
      releases.forEach((type) => window.removeEventListener(type, release, type !== 'blur'));
    };
  }, []);

  return useCallback((action) => { if (pressed.current) waiting.current.push(action); else action(); }, []);
}
