import { useId, type ReactNode } from 'react';
import { InfoTip } from './InfoTip';

/** One yes/no setting: a checkbox with a label, an optional hint and an optional "i" tip, on a row that is fully clickable. */
export function CheckRow({ checked, onChange, label, hint, tip, disabled, card, className = '' }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  /** Always visible line under the label. */
  hint?: ReactNode;
  /** Longer explanation, shown from the "i" next to the label. */
  tip?: ReactNode;
  disabled?: boolean;
  /** Boxed row (standalone settings); the default is a plain row for lists of settings. */
  card?: boolean;
  className?: string;
}) {
  const labelId = useId();
  return (
    <label className={`check-row ${card ? 'is-card' : ''} ${className}`.trim()}>
      <span className="check-row-text"><strong><span id={labelId}>{label}</span>{tip && <InfoTip text={tip} />}</strong>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" aria-labelledby={labelId} className="check-row-input" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
