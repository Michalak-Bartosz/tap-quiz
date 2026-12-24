import { useEffect, type RefObject } from 'react';
import { registerOverlay } from './overlayStack';

/** While a popup is open it holds the focus, and a press outside it and its trigger, or the browser's Back, closes it. */
export function usePopupDismiss(open: boolean, menuRef: RefObject<HTMLElement | null>, triggerRef: RefObject<HTMLElement | null>, onDismiss: () => void): void {
  useEffect(() => {
    if (!open) return;
    menuRef.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) onDismiss();
    };
    document.addEventListener('pointerdown', outside);
    // Like a dialog: Back closes the list, not the screen or the sheet it stands on.
    const unregister = registerOverlay({ dismiss: () => { onDismiss(); triggerRef.current?.focus({ preventScroll: true }); } });
    return () => { document.removeEventListener('pointerdown', outside); unregister(); };
    // Only opening and closing matter: a new callback on each render must not move the focus again.
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
