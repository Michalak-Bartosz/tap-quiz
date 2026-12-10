import { useCallback, useEffect, useRef, useState } from 'react';

/** The non-standard Chromium install prompt event. */
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export type PwaState = {
  /** A new version has been downloaded and waits for the user to reload. */
  updateReady: boolean;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  /** The browser offered installation and the app is not installed yet. */
  canInstall: boolean;
  install: () => Promise<void>;
};

/** True when a new worker is already waiting while the page is controlled by an older one (an update, not a first install). */
export function isUpdate(registration: ServiceWorkerRegistration, hadController: boolean): boolean {
  return hadController && Boolean(registration.waiting);
}

/** Registers the service worker (production only) and exposes update/install state. */
export function usePwa(): PwaState {
  const [updateReady, setUpdateReady] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => { event.preventDefault(); setInstallEvent(event as BeforeInstallPromptEvent); };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let interval: number | undefined;
    let cancelled = false;
    let onVisible: (() => void) | undefined;

    const onControllerChange = () => {
      if (reloadingRef.current || !hadController) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const base = import.meta.env.BASE_URL;
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).then((registration) => {
      if (cancelled) return;
      registrationRef.current = registration;
      if (isUpdate(registration, hadController)) setUpdateReady(true);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (worker?.state === 'installed' && navigator.serviceWorker.controller) setUpdateReady(true);
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdateReady(true);
        });
      });
      // A worker that finished installing between checks (or before the listener existed) is still a waiting update.
      const check = () => { void registration.update().then(() => { if (isUpdate(registration, hadController)) setUpdateReady(true); }).catch(() => undefined); };
      interval = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
      onVisible = () => { if (document.visibilityState === 'visible') check(); };
      document.addEventListener('visibilitychange', onVisible);
    }).catch(() => undefined);

    return () => {
      cancelled = true;
      if (interval) window.clearInterval(interval);
      if (onVisible) document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting;
    if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
    else window.location.reload();
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }, [installEvent]);

  return { updateReady, applyUpdate, dismissUpdate: () => setUpdateReady(false), canInstall: installEvent !== null, install };
}
