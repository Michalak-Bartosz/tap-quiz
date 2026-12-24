import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { usePopupDismiss } from './usePopupDismiss';

export type ActionMenuItem = { label: string; /** Second line that explains the item. */ hint?: string; onSelect: () => void; icon?: IconName; danger?: boolean; ariaLabel?: string; /** Shows the item as a switch (role menuitemcheckbox). */ checked?: boolean };

const MENU_WIDTH = 200;
const EDGE = 8;

/**
 * A "more actions" button that opens a small menu, so a card can show its one or two main actions and keep the rest tidy.
 * Keyboard: Enter / Space / ArrowDown opens, arrows move, Enter picks, Escape closes.
 */
export function ActionMenu({ items, label, className = '', triggerIcon = 'moreHoriz', triggerClass = 'icon-button action-menu-trigger', width = MENU_WIDTH }: {
  items: ActionMenuItem[]; label: string; className?: string; triggerIcon?: IconName;
  /** Look of the button, when it is not the usual square icon. */
  triggerClass?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const place = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    // The real height once the menu is on the page; an estimate for the first pass.
    const height = menuRef.current?.offsetHeight ?? items.length * 40 + 12;
    const fitsBelow = window.innerHeight - rect.bottom >= height + EDGE + 4;
    const fitsAbove = rect.top >= height + EDGE + 4;
    const top = fitsBelow ? rect.bottom + 4 : fitsAbove ? rect.top - height - 4 : Math.max(EDGE, window.innerHeight - height - EDGE);
    const left = Math.max(EDGE, Math.min(rect.right - width, window.innerWidth - width - EDGE));
    setPosition((current) => current && current.top === top && current.left === left ? current : { top, left });
  };
  const close = (refocus = true) => { setOpen(false); if (refocus) triggerRef.current?.focus(); };
  const openMenu = () => { place(); setActive(0); setOpen(true); };

  usePopupDismiss(open, menuRef, triggerRef, () => setOpen(false));

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (index: number) => { close(); items[index]?.onSelect(); };
  // A menu taller than a short window scrolls: the entry the keys move to must not stay out of sight. Only the keys
  // scroll it, so that a pointer resting on a half visible entry does not move the list from under itself.
  const go = (index: number) => {
    setActive(index);
    document.getElementById(`${menuId}-${index}`)?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); go((active + 1) % items.length); break;
      case 'ArrowUp': event.preventDefault(); go((active - 1 + items.length) % items.length); break;
      case 'Home': event.preventDefault(); go(0); break;
      case 'End': event.preventDefault(); go(items.length - 1); break;
      case 'Enter': case ' ': event.preventDefault(); choose(active); break;
      case 'Escape': event.preventDefault(); event.stopPropagation(); close(); break;
      // Focus goes back to the trigger first, so the browser's own Tab step continues from there, not from the end of <body>.
      case 'Tab': close(); break;
    }
  };

  return (
    <>
      <button ref={triggerRef} type="button" className={`${triggerClass} ${className}`.trim()} aria-haspopup="menu" aria-expanded={open}
        aria-controls={open ? menuId : undefined} aria-label={label} title={label}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) openMenu(); } }}>
        <Icon name={triggerIcon} />
      </button>
      {open && position && createPortal(
        <div ref={menuRef} id={menuId} className="select-menu action-menu" role="menu" tabIndex={-1} aria-label={label}
          aria-activedescendant={`${menuId}-${active}`} style={{ top: position.top, left: position.left, width }} onKeyDown={onKeyDown}>
          {items.map((item, index) => (
            <div key={item.label} id={`${menuId}-${index}`} role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked} aria-label={item.ariaLabel}
              className={`select-option${index === active ? ' is-active' : ''}${item.danger ? ' danger' : ''}`}
              onPointerEnter={() => setActive(index)} onClick={() => choose(index)}>
              {item.icon && <Icon name={item.icon} />}
              {item.hint ? <span className="action-menu-text"><strong>{item.label}</strong><small>{item.hint}</small></span> : <span>{item.label}</span>}
              {item.checked !== undefined && <Icon name={item.checked ? 'check' : 'close'} size="1em" />}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
