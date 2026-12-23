import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

/** `swatch` is a colour dot before the label (teams). */
export type SelectOption<V extends string | number> = { value: V; label: string; disabled?: boolean; swatch?: string };

type MenuPosition = { top: number; left: number; width: number; maxHeight: number };

/**
 * Accessible single-choice listbox that replaces the native `<select>` (whose open menu cannot be styled).
 * Keyboard: Arrow keys / Home / End move, Enter or Space picks, Escape closes, typing jumps to a matching option.
 * Pass `labelledBy` (id of a visible label) or `ariaLabel`.
 */
export function Select<V extends string | number>({ options, value, onChange, labelledBy, ariaLabel, placeholder, disabled = false, id, required = false }: {
  options: SelectOption<V>[];
  value: V | '';
  onChange: (value: V) => void;
  labelledBy?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ text: '', timer: 0 });
  const generatedId = useId();
  const menuId = `${generatedId}-menu`;
  const triggerId = id ?? `${generatedId}-trigger`;
  const optionId = (index: number) => `${generatedId}-opt-${index}`;
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const enabled = (index: number) => !options[index]?.disabled;

  const computePosition = useCallback((): MenuPosition => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return { top: 8, left: 8, width: 0, maxHeight: 0 };
    const desired = Math.min(options.length * 40 + 12, 280);
    const below = Math.max(0, window.innerHeight - rect.bottom - 8);
    const above = Math.max(0, rect.top - 8);
    const opensAbove = below < desired && above > below;
    const maxHeight = Math.max(48, Math.min(280, (opensAbove ? above : below) - 5));
    const height = Math.min(desired, maxHeight);
    const width = Math.min(rect.width, window.innerWidth - 16);
    return {
      top: Math.max(8, opensAbove ? rect.top - height - 5 : rect.bottom + 5),
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      maxHeight,
    };
  }, [options.length]);

  const openMenu = () => {
    typeahead.current.text = '';
    setPosition(computePosition());
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : Math.max(0, options.findIndex((_, i) => enabled(i))));
    setOpen(true);
  };
  const close = (refocus = true) => { typeahead.current.text = ''; setOpen(false); if (refocus) triggerRef.current?.focus(); };
  const pick = (index: number) => {
    if (!enabled(index)) return;
    onChange(options[index].value);
    close();
  };
  const move = (from: number, step: 1 | -1) => {
    for (let i = 1; i <= options.length; i++) {
      const next = (from + step * i + options.length * 2) % options.length;
      if (enabled(next)) return next;
    }
    return from;
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => setPosition(computePosition());
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [open, computePosition]);

  useEffect(() => {
    if (open && activeIndex >= 0) document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTypeahead = (key: string) => {
    const state = typeahead.current;
    window.clearTimeout(state.timer);
    state.text += key.toLowerCase();
    state.timer = window.setTimeout(() => { state.text = ''; }, 600);
    const start = open ? activeIndex : selectedIndex;
    for (let i = 0; i < options.length; i++) {
      const index = (Math.max(0, start) + (state.text.length === 1 ? i + 1 : i)) % options.length;
      if (enabled(index) && options[index].label.toLowerCase().startsWith(state.text)) {
        if (open) setActiveIndex(index); else onChange(options[index].value);
        return;
      }
    }
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); if (!open) openMenu(); }
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) onTypeahead(event.key);
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); setActiveIndex((i) => move(i, 1)); break;
      case 'ArrowUp': event.preventDefault(); setActiveIndex((i) => move(i < 0 ? 0 : i, -1)); break;
      case 'Home': event.preventDefault(); setActiveIndex(move(-1, 1)); break;
      case 'End': event.preventDefault(); setActiveIndex(move(options.length, -1)); break;
      case 'Enter': case ' ': event.preventDefault(); if (activeIndex >= 0) pick(activeIndex); break;
      case 'Escape': event.preventDefault(); event.stopPropagation(); close(); break;
      // Focus goes back to the trigger first, so the browser's own Tab step continues from there, not from the end of <body>.
      case 'Tab': close(); break;
      default: if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) onTypeahead(event.key);
    }
  };

  return (
    <div className="select-wrap">
      <button ref={triggerRef} id={triggerId} type="button" className="select-trigger" disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-labelledby={labelledBy ? `${labelledBy} ${triggerId}` : undefined}
        aria-label={labelledBy ? undefined : ariaLabel}
        onClick={() => (open ? close(false) : openMenu())} onKeyDown={onTriggerKeyDown}>
        {selected?.swatch && <span className="select-swatch" style={{ backgroundColor: selected.swatch }} aria-hidden="true" />}
        <span className="select-value">{selected ? selected.label : <span className="select-placeholder">{placeholder ?? ''}</span>}</span>
        <span className="select-chevron" aria-hidden="true"><Icon name="expandMore" size="1.4em" /></span>
      </button>
      {open && position && createPortal(
        <div ref={menuRef} id={menuId} className="select-menu" role="listbox" tabIndex={-1}
          aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : ariaLabel}
          aria-required={required || undefined}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          style={{ top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight }}
          onKeyDown={onMenuKeyDown}>
          {options.map((option, index) => (
            <div key={String(option.value)} id={optionId(index)} role="option" aria-selected={index === selectedIndex}
              aria-disabled={option.disabled || undefined}
              className={`select-option${index === activeIndex ? ' is-active' : ''}`}
              onPointerEnter={() => enabled(index) && setActiveIndex(index)}
              onClick={() => pick(index)}>
              {option.swatch && <i className="select-swatch" style={{ backgroundColor: option.swatch }} aria-hidden="true" />}
              <span>{option.label}</span>
              {index === selectedIndex && <Icon name="check" />}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
