import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { type Team } from '../domain';
import { Icon } from '../ui/Icon';
import type { Locale } from '../i18n';
import { teamLabel } from '../i18n/teamNames';


export function TeamSelector({ teams, value, label, locale, disabled = false, onChange }: {
  teams: Team[];
  locale: Locale;
  value?: string;
  label: string;
  disabled?: boolean;
  onChange: (teamId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const team = teams.find((candidate) => candidate.id === value);
  const focusOption = (index: number) => optionRefs.current[index]?.focus();
  const calculateMenuPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return { top: 8, left: 8, width: 0, maxHeight: 0 };
    const width = Math.min(rect.width, Math.max(0, window.innerWidth - 16));
    const desiredHeight = Math.min(teams.length * 36 + 12, 250);
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 8);
    const spaceAbove = Math.max(0, rect.top - 8);
    const opensAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
    const availableSpace = opensAbove ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(48, Math.min(250, availableSpace - 5));
    const height = Math.min(desiredHeight, maxHeight);
    const top = opensAbove ? rect.top - height - 5 : rect.bottom + 5;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    return {
      top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
      left,
      width,
      maxHeight,
    };
  }, [teams.length]);
  const openMenu = () => {
    setMenuPosition(calculateMenuPosition());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node &&
        !pickerRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const selectedIndex = teams.findIndex((candidate) => candidate.id === value);
    focusOption(Math.max(0, selectedIndex));
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open, teams, value]);

  useLayoutEffect(() => {
    if (!open) return;
    const updateMenuPosition = () => setMenuPosition(calculateMenuPosition());
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, calculateMenuPosition]);

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!open) openMenu();
    else focusOption(event.key === 'ArrowDown' ? 0 : teams.length - 1);
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !teams.length) return;
    event.preventDefault();
    const currentIndex = optionRefs.current.findIndex((option) => option === document.activeElement);
    const index = currentIndex < 0 ? Math.max(0, teams.findIndex((candidate) => candidate.id === value)) : currentIndex;
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? teams.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + teams.length) % teams.length;
    focusOption(nextIndex);
  };

  return (
    <div className="team-select-wrap" ref={pickerRef} style={{ color: team?.color ?? '#005445' }}
      onBlur={(event) => {
        const target = event.relatedTarget;
        if (!(target instanceof Node) ||
          (!pickerRef.current?.contains(target) && !menuRef.current?.contains(target))) setOpen(false);
      }}>
      <button ref={triggerRef} type="button" className="team-select"
        aria-label={team ? `${label}: ${teamLabel(team, locale)}` : label} aria-haspopup="listbox"
        aria-expanded={open} aria-controls={menuId}
        disabled={disabled || teams.length === 0}
        onClick={() => open ? setOpen(false) : openMenu()} onKeyDown={handleTriggerKeyDown}>
        <span className="team-select-value">{teamLabel(team, locale) ?? label}</span>
        <span className="team-select-chevron" aria-hidden="true"><Icon name="expandMore" size="1.2em" /></span>
      </button>
      {open && menuPosition && createPortal(
        <div ref={menuRef} id={menuId} className="team-select-menu" role="listbox" aria-label={label}
          style={{
            top: menuPosition.top,
            left: menuPosition.left,
            width: menuPosition.width,
            maxHeight: menuPosition.maxHeight,
          }}
          onKeyDown={handleMenuKeyDown}>
          {teams.map((optionTeam, index) => {
            const selected = optionTeam.id === value;
            return (
              <button key={optionTeam.id} ref={(element) => { optionRefs.current[index] = element; }}
                type="button" className="team-select-option" role="option" aria-selected={selected}
                tabIndex={selected || (!value && index === 0) ? 0 : -1}
                style={selected ? {
                  backgroundColor: `color-mix(in srgb, ${optionTeam.color} 12%, var(--card))`,
                } : undefined}
                onClick={() => {
                  onChange(optionTeam.id);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}>
                <span className="team-option-swatch" style={{ backgroundColor: optionTeam.color }} />
                <span>{teamLabel(optionTeam, locale)}</span>
                {selected && <span className="team-option-check"><Icon name="check" /></span>}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
