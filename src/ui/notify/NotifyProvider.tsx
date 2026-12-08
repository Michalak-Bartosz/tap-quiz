import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createToastStore, type Toast, type ToastInput, type ToastStore } from './toastStore';

const StoreContext = createContext<ToastStore | null>(null);

export function NotifyProvider({ children, store }: { children: ReactNode; store?: ToastStore }) {
  const value = useMemo(() => store ?? createToastStore(), [store]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

function useStore(): ToastStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('NotifyProvider is missing');
  return store;
}

export function useToasts(): readonly Toast[] {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export type Notify = Pick<ToastStore, 'show' | 'dismiss' | 'clear'>;

/** Stable handle for showing and dismissing toasts from any component or hook. */
export function useNotify(): Notify {
  const store = useStore();
  return useMemo(() => ({ show: store.show, dismiss: store.dismiss, clear: store.clear }), [store]);
}

/**
 * Keeps one sticky toast in step with state: shown while `spec` is set, replaced in place when it
 * changes, and removed when it becomes null. The action handler may change every render.
 */
export function useStickyToast(id: string, spec: Omit<ToastInput, 'id' | 'sticky'> | null) {
  const notify = useNotify();
  const latest = useRef(spec);
  latest.current = spec;
  const actionLabel = spec?.action?.label;
  const key = spec ? `${spec.tone ?? ''}|${spec.message}|${spec.detail ?? ''}|${actionLabel ?? ''}` : '';
  useEffect(() => {
    const current = latest.current;
    if (!current) { notify.dismiss(id); return; }
    notify.show({
      ...current,
      id,
      sticky: true,
      action: current.action && { label: current.action.label, onClick: () => latest.current?.action?.onClick() },
      onDismiss: () => latest.current?.onDismiss?.()
    });
    // The toast is rebuilt only when what the person sees changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, id, notify]);
  useEffect(() => () => notify.dismiss(id), [id, notify]);
}

/** Shows an error toast whenever `message` appears or changes. Nothing happens while it is empty. */
export function useErrorToast(id: string, message: string | null | undefined) {
  const notify = useNotify();
  useEffect(() => {
    if (message) notify.show({ id, tone: 'error', message });
  }, [id, message, notify]);
}
