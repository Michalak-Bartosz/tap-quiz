import { useLayoutEffect, useRef } from 'react';

/**
 * A new screen starts at its top. The page would otherwise keep the scroll of the one before, which on a phone is wherever
 * the button that led here was: a question opened with its clock and text already scrolled away.
 */
export function useScrollToTop(screenKey: string) {
  const first = useRef(screenKey);
  // Before the screen's own effects, so one that brings something into view still can.
  useLayoutEffect(() => {
    if (first.current === screenKey) return;
    first.current = '';
    // Only when there is something to scroll back: on Safari for iPhone a call that moves nothing still left the next screen's
    // slider deaf to a dragging finger.
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }, [screenKey]);
}
