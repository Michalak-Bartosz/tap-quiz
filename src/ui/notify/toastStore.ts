export type ToastTone = 'info' | 'success' | 'warning' | 'error';
export type ToastAction = { label: string; onClick: () => void };

export type ToastInput = {
  /** Same id replaces the visible toast in place (used for status that changes, e.g. a connection). */
  id?: string;
  tone?: ToastTone;
  message: string;
  detail?: string;
  action?: ToastAction;
  /** Milliseconds before auto-dismiss. Defaults depend on tone and on whether an action is offered. */
  duration?: number;
  /** Stays until dismissed or removed by code. */
  sticky?: boolean;
  /** Called only when the person closes the toast, not on auto-dismiss or code removal. */
  onDismiss?: () => void;
};

export type Toast = {
  id: string;
  tone: ToastTone;
  message: string;
  detail?: string;
  action?: ToastAction;
  /** null = sticky. */
  duration: number | null;
  onDismiss?: () => void;
  /** Identical messages collapse into one toast with a counter. */
  count: number;
  /** Bumped whenever the toast is re-shown so its timer restarts. */
  revision: number;
};

/** Toasts rendered at once; the rest wait in the queue and appear as room frees up. */
export const MAX_VISIBLE_TOASTS = 4;
/** Hard cap so a runaway producer cannot grow the queue without bound. */
export const MAX_TOASTS = 20;

export function defaultDuration(tone: ToastTone, hasAction: boolean): number {
  if (tone === 'error') return 9000;
  if (hasAction) return 8000;
  return tone === 'warning' ? 7000 : 5000;
}

export type ToastStore = {
  show: (input: ToastInput) => string;
  dismiss: (id: string, byUser?: boolean) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => readonly Toast[];
};

export function createToastStore(): ToastStore {
  let toasts: readonly Toast[] = [];
  let serial = 0;
  const listeners = new Set<() => void>();
  const commit = (next: readonly Toast[]) => { toasts = next; listeners.forEach((listener) => listener()); };

  const show = (input: ToastInput): string => {
    const tone = input.tone ?? 'info';
    const duration = input.sticky ? null : input.duration ?? defaultDuration(tone, Boolean(input.action));
    const existing = toasts.find((toast) => input.id
      ? toast.id === input.id
      : toast.tone === tone && toast.message === input.message && toast.detail === input.detail);
    if (existing) {
      const next: Toast = {
        ...existing,
        tone,
        message: input.message,
        detail: input.detail,
        action: input.action,
        duration,
        onDismiss: input.onDismiss,
        count: input.id ? existing.count : existing.count + 1,
        revision: existing.revision + 1
      };
      commit(toasts.map((toast) => (toast === existing ? next : toast)));
      return existing.id;
    }
    const id = input.id ?? `toast-${++serial}`;
    const created: Toast = { id, tone, message: input.message, detail: input.detail, action: input.action, duration, onDismiss: input.onDismiss, count: 1, revision: 0 };
    // Drop the oldest transient toast first when over the cap.
    let next = [...toasts, created];
    while (next.length > MAX_TOASTS) {
      const drop = next.findIndex((toast) => toast.duration !== null);
      next = next.filter((_, index) => index !== (drop < 0 ? 0 : drop));
    }
    commit(next);
    return id;
  };

  const dismiss = (id: string, byUser = false) => {
    const target = toasts.find((toast) => toast.id === id);
    if (!target) return;
    commit(toasts.filter((toast) => toast !== target));
    if (byUser) target.onDismiss?.();
  };

  return {
    show,
    dismiss,
    clear: () => commit([]),
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => toasts
  };
}
