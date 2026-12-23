import { useEffect, useRef } from 'react';

/** Open dialogs, newest last, so the browser's Back can close the one on top instead of leaving the screen behind it. */
type Overlay = { dismiss: () => void };
const open: Overlay[] = [];

export function registerOverlay(overlay: Overlay): () => void {
  open.push(overlay);
  return () => {
    const at = open.lastIndexOf(overlay);
    if (at >= 0) open.splice(at, 1);
  };
}

/** Closes the newest dialog. False when none is open; a dialog that must be answered stays and still counts. */
export function dismissTopOverlay(): boolean {
  const top = open[open.length - 1];
  top?.dismiss();
  return !!top;
}

/** Lists this component as an open dialog while it is mounted; `dismiss` is left out for one that must be answered. */
export function useOverlay(dismiss: (() => void) | undefined) {
  const latest = useRef(dismiss);
  latest.current = dismiss;
  useEffect(() => registerOverlay({ dismiss: () => latest.current?.() }), []);
}

/** Gives the browser's Back an action of its own while mounted, for a step that is not a dialog but must not just drop to the library. */
export function BackAction({ onBack }: { onBack: () => void }) {
  useOverlay(onBack);
  return null;
}
