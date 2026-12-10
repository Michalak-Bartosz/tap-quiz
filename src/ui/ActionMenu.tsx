import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';

export type ActionMenuItem = { label: string; onSelect: () => void; icon?: IconName; danger?: boolean; ariaLabel?: string; /** Shows the item as a switch (role menuitemcheckbox). */ checked?: boolean };

/**
 * A "more actions" button that opens a small menu, so a card can show its one or two main actions and keep the rest tidy.
 * Keyboard: Enter / Space / ArrowDown opens, arrows move, Enter picks, Escape closes.
 */
export function ActionMenu({ items, label, className = '', triggerIcon }: { items: ActionMenuItem[]; label: string; className?: string; triggerIcon?: IconName }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const MENU_WIDTH = 200;

  const place = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = items.length * 40 + 12;
    const opensAbove = window.innerHeight - rect.bottom < height + 12 && rect.top > height + 12;
    setPosition({
      top: opensAbove ? rect.top - height - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
    });
  };
  const close = (refocus = true) => { setOpen(false); if (refocus) triggerRef.current?.focus(); };
  const openMenu = () => { place(); setActive(0); setOpen(true); };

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
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (index: number) => { close(); items[index]?.onSelect(); };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); setActive((i) => (i + 1) % items.length); break;
      case 'ArrowUp': event.preventDefault(); setActive((i) => (i - 1 + items.length) % items.length); break;
      case 'Home': event.preventDefault(); setActive(0); break;
      case 'End': event.preventDefault(); setActive(items.length - 1); break;
      case 'Enter': case ' ': event.preventDefault(); choose(active); break;
      case 'Escape': event.preventDefault(); close(); break;
      // Focus goes back to the trigger first, so the browser's own Tab step continues from there, not from the end of <body>.
      case 'Tab': close(); break;
    }
  };

  return (
    <>
      <button ref={triggerRef} type="button" className={`icon-button action-menu-trigger ${className}`} aria-haspopup="menu" aria-expanded={open}
        aria-controls={open ? menuId : undefined} aria-label={label} title={label}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) openMenu(); } }}>
        {triggerIcon ? <Icon name={triggerIcon} /> : <span aria-hidden="true">⋯</span>}
      </button>
      {open && position && createPortal(
        <div ref={menuRef} id={menuId} className="select-menu action-menu" role="menu" tabIndex={-1} aria-label={label}
          aria-activedescendant={`${menuId}-${active}`} style={{ top: position.top, left: position.left, width: MENU_WIDTH }} onKeyDown={onKeyDown}>
          {items.map((item, index) => (
            <div key={item.label} id={`${menuId}-${index}`} role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked} aria-label={item.ariaLabel}
              className={`select-option${index === active ? ' is-active' : ''}${item.danger ? ' danger' : ''}`}
              onPointerEnter={() => setActive(index)} onClick={() => choose(index)}>
              {item.icon && <Icon name={item.icon} />}
              <span>{item.label}</span>
              {item.checked !== undefined && <Icon name={item.checked ? 'check' : 'close'} size="1em" />}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
