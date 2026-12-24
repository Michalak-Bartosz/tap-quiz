import { useEffect, type RefObject } from 'react';

/** While a popup is open it holds the focus, and a press outside it and its trigger closes it. */
export function usePopupDismiss(open: boolean, menuRef: RefObject<HTMLElement | null>, triggerRef: RefObject<HTMLElement | null>, onDismiss: () => void): void {
  useEffect(() => {
    if (!open) return;
    menuRef.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) onDismiss();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
    // Only opening and closing matter: a new callback on each render must not move the focus again.
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
