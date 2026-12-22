import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MasterCommand, MasterEvent } from './protocol';
import type { LinkStatus, SerialLink } from './serialLink';

/** Web Serial exists on desktop Chrome, Edge and Firefox; elsewhere the buttons are not offered at all. */
export const buzzerHardwareSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator;

/**
 * The Host's physical buttons. The serial code is a chunk of its own that loads only where Web Serial exists, ahead of any
 * click: the port picker must open while the click still counts.
 */
export function useBuzzerHardware(onEvent: (event: MasterEvent) => void) {
  const supported = buzzerHardwareSupported();
  const [link, setLink] = useState<SerialLink | null>(null);
  const listener = useRef(onEvent);
  listener.current = onEvent;

  useEffect(() => {
    if (!supported) return;
    let created: SerialLink | null = null;
    let gone = false;
    import('./serialLink').then(({ createSerialLink }) => {
      if (gone) return;
      created = createSerialLink();
      created.onEvent((event) => listener.current(event));
      setLink(created);
    }, () => { /* The chunk did not load (offline after an update): the buttons stay unavailable, the game goes on. */ });
    return () => {
      gone = true;
      void created?.disconnect();
      setLink(null);
    };
  }, [supported]);

  const status = useSyncExternalStore<LinkStatus>(
    useCallback((notify) => link?.subscribe(notify) ?? (() => {}), [link]),
    () => link?.getStatus() ?? 'idle',
  );

  return {
    supported,
    available: link !== null,
    status,
    connect: useCallback(() => void link?.connect(), [link]),
    resume: useCallback(() => void link?.resume(), [link]),
    disconnect: useCallback(() => void link?.disconnect(), [link]),
    send: useCallback((command: MasterCommand) => link?.send(command), [link]),
  };
}
