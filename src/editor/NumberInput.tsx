import { useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { formatNumberText, parseNumberText, stepNumber } from './numberText';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'step' | 'inputMode'> & {
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
  /** Limits of the arrow keys. A typed number outside them is kept and reported by the quiz validation. */
  min?: number;
  max?: number;
  step?: number | 'any';
  /** When true, clearing the field commits `undefined` (optional values such as the clip end). */
  optional?: boolean;
};

/**
 * A number typed as text, because `<input type="number">` drops the comma of "1,5" in a browser that is not Polish and
 * silently makes it 15. The raw text stays while the field is edited, so clearing it or typing "-" / "0," does not snap back;
 * unfinished text is not committed and the real value returns on blur.
 */
export function NumberInput({ value, onCommit, optional, onBlur, onKeyDown, min, max, step, ...rest }: Props) {
  const locale = document.documentElement.lang;
  const [draft, setDraft] = useState<string | null>(null);
  const typed = draft === null ? undefined : parseNumberText(draft, locale);
  // The value may change from outside while the field has focus (undo): the draft no longer describes it then.
  const shown = draft !== null && (typed === undefined || typed === value) ? draft : formatNumberText(value, locale);
  const whole = Number.isInteger(step);
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    setDraft(null);
    onCommit(stepNumber(value, event.key === 'ArrowUp' ? 1 : -1, { step: typeof step === 'number' ? step : 1, min, max }));
  };
  return (
    <input
      {...rest}
      type="text"
      autoComplete="off"
      // The iPhone number pads have no minus sign.
      inputMode={min === undefined || min < 0 ? 'text' : whole ? 'numeric' : 'decimal'}
      value={shown}
      onKeyDown={onKey}
      onChange={(event) => {
        const raw = event.target.value;
        if (/[^\d\s.,e+-]/i.test(raw)) return;
        setDraft(raw);
        if (raw.trim() === '') { if (optional) onCommit(undefined); return; }
        const parsed = parseNumberText(raw, locale);
        if (parsed !== undefined) onCommit(parsed);
      }}
      onBlur={(event) => { setDraft(null); onBlur?.(event); }}
    />
  );
}
