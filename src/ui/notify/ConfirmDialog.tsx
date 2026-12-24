import { useId, useRef, type ReactNode } from 'react';
import { Modal } from './Modal';

export type ConfirmDialogProps = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** A second way forward, between the two, when the decision has more than one. */
  other?: { label: string; onSelect: () => void };
  /** Destructive choices are styled as danger and focus starts on the safe button. */
  tone?: 'default' | 'danger';
  onConfirm: () => void;
  /** Cancel button, Escape, and a click on the backdrop. */
  onCancel: () => void;
  /** False when leaving without choosing would be ambiguous: Escape and the backdrop then do nothing. */
  dismissible?: boolean;
};

/** Modal decision dialog: Escape cancels, and a destructive choice starts with focus on the safe button. */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, other, tone = 'default', dismissible = true, onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal role="alertdialog" tone={tone} labelledBy={titleId} describedBy={body ? bodyId : undefined} initialFocus={tone === 'danger' ? cancelRef : confirmRef} onDismiss={dismissible ? onCancel : undefined}>
      <h2 id={titleId}>{title}</h2>
      {body && <p id={bodyId}>{body}</p>}
      <div className="dialog-actions">
        <button ref={cancelRef} type="button" className="button button-quiet" onClick={onCancel}>{cancelLabel}</button>
        {other && <button type="button" className="button button-quiet" onClick={other.onSelect}>{other.label}</button>}
        <button ref={confirmRef} type="button" className={`button button-primary ${tone === 'danger' ? 'button-danger' : ''}`} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
