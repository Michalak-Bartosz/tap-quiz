import type { ReactNode } from 'react';

/** One yes/no setting: a checkbox with a label and an optional hint, on a row that is fully clickable. */
export function CheckRow({ checked, onChange, label, hint, disabled, card, className = '' }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  /** Boxed row (standalone settings); the default is a plain row for lists of settings. */
  card?: boolean;
  className?: string;
}) {
  return (
    <label className={`check-row ${card ? 'is-card' : ''} ${className}`.trim()}>
      <span className="check-row-text"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" className="check-row-input" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
