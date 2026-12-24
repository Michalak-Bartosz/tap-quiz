import { useEffect, useRef } from 'react';

/** Taps closer than this, in time and place, are one double tap. Phones do not always count them as such. */
const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_PX = 40;

/** The latest press on any screen that asks for its own clicks. */
let last: { view: string; at: number; x: number; y: number } | undefined;

/**
 * Swallows the rest of a double-click (or double tap) that began before `view` was shown: its second press lands on whatever
 * stands there now, which could end a question, skip its result or answer the next one. A view's own double-clicks go through.
 */
export function useOwnClicks(view: string) {
  const current = useRef(view);
  current.current = view;
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // 0 from the keyboard; 1 for a single press, more for every repeat at the same spot.
      if (event.detail === 0) return;
      const { clientX: x, clientY: y, timeStamp: at } = event;
      const doubleTap = (event as PointerEvent).pointerType === 'touch' && last !== undefined &&
        at - last.at < DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) < DOUBLE_TAP_PX;
      if ((event.detail > 1 || doubleTap) && last?.view !== current.current) {
        event.preventDefault();
        event.stopPropagation();
        // The series goes on, so the next press of it is still one of them.
        if (last) last.at = at;
        return;
      }
      last = { view: current.current, at, x, y };
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
}
