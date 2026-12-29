import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useOverlay } from '../overlayStack';
import { trapTab, useLostFocusKeys } from '../useModalFocus';

type ModalProps = {
  labelledBy: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  tone?: 'default' | 'danger';
  /** Where focus starts. */
  initialFocus: RefObject<HTMLElement | null>;
  /** Extra class of the card, for a dialog with its own width or content styles. */
  className?: string;
  /** Escape, Back and a click on the backdrop; absent when the dialog must be answered. */
  onDismiss?: () => void;
  children: ReactNode;
};

/** The shell of every modal dialog: focus is trapped, the page behind is inert, focus returns on close. */
export function Modal({ labelledBy, describedBy, role = 'dialog', tone = 'default', className, initialFocus, onDismiss, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useOverlay(onDismiss);
  useLostFocusKeys(dialogRef, onDismiss);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    // A dialog opened over another one leaves the page inert when it closes: the first one is still up.
    const wasInert = root?.hasAttribute('inert');
    root?.setAttribute('inert', '');
    initialFocus.current?.focus();
    return () => {
      if (!wasInert) root?.removeAttribute('inert');
      if (previous?.isConnected) previous.focus();
    };
  }, [initialFocus]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { event.stopPropagation(); onDismiss?.(); return; }
    trapTab(event, dialogRef.current);
  };

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onDismiss?.(); }} onKeyDown={onKeyDown}>
      <div ref={dialogRef} className={className ? `dialog-card ${className}` : 'dialog-card'} data-tone={tone} role={role} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy}>
        {children}
      </div>
    </div>,
    document.body
  );
}
