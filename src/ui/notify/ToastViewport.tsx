import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../Icon';
import { useNotify, useToasts } from './NotifyProvider';
import { MAX_VISIBLE_TOASTS, type Toast, type ToastTone } from './toastStore';

const TONE_ICON: Record<ToastTone, IconName> = { info: 'info', success: 'checkCircle', warning: 'warning', error: 'cancel' };

function ToastItem({ toast, dismissLabel }: { toast: Toast; dismissLabel: string }) {
  const { dismiss } = useNotify();
  const [paused, setPaused] = useState(false);
  const remaining = useRef<number | null>(toast.duration);
  const revision = useRef(toast.revision);

  // A re-shown toast (same id, new content) starts its countdown again.
  if (revision.current !== toast.revision) { revision.current = toast.revision; remaining.current = toast.duration; }

  useEffect(() => {
    if (paused || remaining.current === null) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => dismiss(toast.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      if (remaining.current !== null) remaining.current = Math.max(1500, remaining.current - (Date.now() - startedAt));
    };
  }, [paused, toast.id, toast.revision, toast.duration, dismiss]);

  return (
    <div
      className="toast-item"
      data-tone={toast.tone}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
    >
      <Icon name={TONE_ICON[toast.tone]} className="toast-icon" />
      <div className="toast-body">
        <span className="toast-message">{toast.message}{toast.count > 1 && <b className="toast-count" aria-label={`×${toast.count}`}>×{toast.count}</b>}</span>
        {toast.detail && <small>{toast.detail}</small>}
      </div>
      {toast.action && (
        <button type="button" className="toast-action" onClick={() => { toast.action?.onClick(); dismiss(toast.id); }}>{toast.action.label}</button>
      )}
      <button type="button" className="toast-close" aria-label={dismissLabel} onClick={() => dismiss(toast.id, true)}><Icon name="close" /></button>
    </div>
  );
}

/** Fixed, out-of-flow stack, so a toast never moves the page and is visible wherever the page is scrolled. */
export function ToastViewport({ dismissLabel }: { dismissLabel: string }) {
  const toasts = useToasts();
  const visible = toasts.slice(0, MAX_VISIBLE_TOASTS);
  const queued = toasts.length - visible.length;
  return (
    <div className="toast-viewport">
      {visible.map((toast) => <ToastItem key={toast.id} toast={toast} dismissLabel={dismissLabel} />)}
      {queued > 0 && <div className="toast-queued" aria-hidden="true">+{queued}</div>}
    </div>
  );
}
