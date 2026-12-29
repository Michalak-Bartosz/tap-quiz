import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useOverlay } from './overlayStack';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside `root`: from the last control it goes to the first, and back. */
export function trapTab(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>, root: HTMLElement | null) {
  if (event.key !== 'Tab' || !root) return;
  const active = document.activeElement;
  // A dialog opened from this one is its child in React, so its keys bubble here; while focus is in that one, it is its to trap.
  const holder = active?.closest('[aria-modal="true"]');
  if (holder && holder !== root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.getClientRects().length > 0);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const outside = active === root || !root.contains(active);
  if (event.shiftKey && (active === first || outside)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (active === last || !root.contains(active))) { event.preventDefault(); first.focus(); }
}

/**
 * A click on the dialog's own text, or the focused control leaving the screen, drops the focus onto the page, where the
 * dialog's key handler never hears it. Escape and Tab still belong to the dialog on top then.
 */
export function useLostFocusKeys(ref: RefObject<HTMLElement | null>, onDismiss: (() => void) | undefined) {
  const latest = useRef(onDismiss);
  latest.current = onDismiss;
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.target !== document.body) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== ref.current) return;
      if (event.key === 'Escape') latest.current?.();
      else trapTab(event, ref.current);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ref]);
}

/**
 * The keyboard side of a modal dialog: focus moves into it, Tab stays inside, Escape and Back close it, and focus returns to the
 * control that opened it. Put `ref`, `onKeyDown` and `tabIndex={-1}` on the element with `aria-modal`.
 */
export function useModalFocus<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  useOverlay(onClose);
  useLostFocusKeys(ref, onClose);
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
