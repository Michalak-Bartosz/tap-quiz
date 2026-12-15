import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export type RadioCardOption<T extends string | number | boolean> = { value: T; title: ReactNode; hint?: ReactNode; icon?: ReactNode };

/** A few big either-or choices (for example solo or teams). Arrow keys move the selection, as in any radio group. */
export function RadioCards<T extends string | number | boolean>({ value, onChange, options, label }: { value: T; onChange: (value: T) => void; options: RadioCardOption<T>[]; label: string }) {
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const current = options.findIndex((option) => option.value === value);
    const next = options[(current + step + options.length) % options.length];
    onChange(next.value);
    group.current?.querySelectorAll<HTMLElement>('[role=radio]')[options.indexOf(next)]?.focus();
  };
  return (
    <div className="radio-cards" role="radiogroup" aria-label={label} ref={group} onKeyDown={onKeyDown}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button key={String(option.value)} type="button" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1} className={`radio-card ${selected ? 'is-selected' : ''}`} onClick={() => onChange(option.value)}>
            {option.icon && <span className="radio-card-icon" aria-hidden="true">{option.icon}</span>}
            <span className="radio-card-text"><strong>{option.title}</strong>{option.hint && <small>{option.hint}</small>}</span>
          </button>
        );
      })}
    </div>
  );
}
