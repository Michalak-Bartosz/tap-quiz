import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useOverlay } from './overlayStack';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside `root`: from the last control it goes to the first, and back. */
export function trapTab(event: KeyboardEvent, root: HTMLElement | null) {
  if (event.key !== 'Tab' || !root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.getClientRects().length > 0);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const outside = active === root || !root.contains(active);
  if (event.shiftKey && (active === first || outside)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (active === last || !root.contains(active))) { event.preventDefault(); first.focus(); }
}

/**
 * The keyboard side of a modal dialog: focus moves into it, Tab stays inside, Escape and Back close it, and focus returns to the
 * control that opened it. Put `ref`, `onKeyDown` and `tabIndex={-1}` on the element with `aria-modal`.
 */
export function useModalFocus<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  useOverlay(onClose);
  // Read while rendering: by the time effects run, making the page behind inert may already have dropped the focus.
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  useEffect(() => {
    ref.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, [opener]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
    trapTab(event, ref.current);
  };
  return { ref, onKeyDown };
}
