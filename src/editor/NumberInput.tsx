import { useState, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
  /** When true, clearing the field commits `undefined` (optional values such as the clip end). */
  optional?: boolean;
};

/**
 * Number input that keeps its raw text, so clearing it or typing "-" / "0." does not snap back
 * mid-edit (a controlled number input would turn an emptied field into "0" and then "045").
 * Unparseable or empty text is not committed; the field snaps back to the real value on blur.
 */
export function NumberInput({ value, onCommit, optional, onBlur, ...rest }: Props) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  // Keep the raw text while it is being edited; follow the real value when it changed from outside (undo, kind change).
  const editing = text === '' || text === '-' || Number(text) === value;
  const shown = editing ? text : value === undefined ? '' : String(value);
  return (
    <input
      {...rest}
      type="number"
      value={shown}
      onChange={(event) => {
        const raw = event.target.value;
        setText(raw);
        if (raw === '') { if (optional) onCommit(undefined); return; }
        const parsed = Number(raw);
        if (raw !== '-' && Number.isFinite(parsed)) onCommit(parsed);
      }}
      onBlur={(event) => { setText(value === undefined ? '' : String(value)); onBlur?.(event); }}
    />
  );
}
