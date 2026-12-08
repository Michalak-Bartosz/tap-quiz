import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type ConfirmDialogProps = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** Destructive choices are styled as danger and focus starts on the safe button. */
  tone?: 'default' | 'danger';
  onConfirm: () => void;
  /** Cancel button, Escape, and a click on the backdrop. */
  onCancel: () => void;
  /** False when leaving without choosing would be ambiguous: Escape and the backdrop then do nothing. */
  dismissible?: boolean;
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Modal decision dialog: focus is trapped, Escape cancels, the page behind is inert, focus returns on close. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, tone = 'default', dismissible = true, onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelHandler = useRef(onCancel);
  cancelHandler.current = onCancel;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    (tone === 'danger' ? cancelRef : confirmRef).current?.focus();
    return () => {
      root?.removeAttribute('inert');
      if (previous?.isConnected) previous.focus();
    };
  }, [tone]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); if (dismissible) cancelHandler.current(); return; }
    if (event.key !== 'Tab') return;
    const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) { event.preventDefault(); first.focus(); }
  };

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (dismissible && event.target === event.currentTarget) onCancel(); }} onKeyDown={onKeyDown}>
      <div ref={dialogRef} className="dialog-card" data-tone={tone} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={body ? bodyId : undefined}>
        <h2 id={titleId}>{title}</h2>
        {body && <p id={bodyId}>{body}</p>}
        <div className="dialog-actions">
          <button ref={cancelRef} type="button" className="button button-quiet" onClick={onCancel}>{cancelLabel}</button>
          <button ref={confirmRef} type="button" className={`button button-primary ${tone === 'danger' ? 'button-danger' : ''}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
