import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { copy } from '../i18n';
import { Icon } from './Icon';

type Placement = { top: number; left: number; width: number; below: boolean };

const TIP_WIDTH = 280;
const EDGE = 8;

/**
 * A small "i" button that explains an option. The text shows on hover, on keyboard focus and on tap (tap again, Escape or
 * a tap elsewhere closes it), so it works with a mouse, a keyboard and a touch screen. Used by every setting that needs
 * more than its label to be understood.
 */
export function InfoTip({ text, className = '' }: { text: ReactNode; className?: string }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState<Placement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const open = hovered || focused || pinned;
  const locale = document.documentElement.lang === 'pl' ? 'pl' : 'en';

  const position = useCallback(() => {
    const anchor = button.current?.getBoundingClientRect();
    if (!anchor) return;
    const width = Math.min(TIP_WIDTH, window.innerWidth - EDGE * 2);
    const height = tip.current?.offsetHeight ?? 0;
    const fitsBelow = anchor.bottom + height + 10 <= window.innerHeight;
    const fitsAbove = anchor.top - height - 10 >= EDGE;
    const left = Math.max(EDGE, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - EDGE));
    // With large letters on a phone sideways neither side may have room: the bubble then covers its button, and stays on screen.
    const top = fitsBelow ? anchor.bottom + 6 : fitsAbove ? anchor.top - height - 6 : Math.max(EDGE, window.innerHeight - height - EDGE);
    setPlace({ top, left, width, below: fitsBelow || !fitsAbove });
  }, []);

  useLayoutEffect(() => { if (open) position(); else setPlace(null); }, [open, position, text]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setPinned(false); setHovered(false); setFocused(false); } };
    const onPointerDown = (event: PointerEvent) => {
      if (!button.current?.contains(event.target as Node)) { setPinned(false); setFocused(false); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, position]);

  return (
    <>
      <button ref={button} type="button" className={`info-tip ${open ? 'is-open' : ''} ${className}`.trim()} aria-label={copy(locale, 'moreInfo')} aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); setPinned((value) => !value); }}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocused(true); }}
        onBlur={() => { setFocused(false); setPinned(false); }}
        onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setPinned(false); setHovered(false); setFocused(false); } }}>
        <Icon name="info" size="1em" />
      </button>
      {open && createPortal(
        <span ref={tip} id={tipId} role="tooltip" className={`info-tip-bubble ${place?.below === false ? 'is-above' : ''}`}
          style={{ top: place?.top ?? 0, left: place?.left ?? 0, width: place?.width ?? TIP_WIDTH, visibility: place ? 'visible' : 'hidden' }}>{text}</span>,
        document.body,
      )}
    </>
  );
}

/** A setting's label with its tip beside it. `id` goes on the label text, so a Select can be labelled by it. */
export function LabelWithTip({ id, label, tip }: { id?: string; label: ReactNode; tip?: ReactNode }) {
  return <span className="label-with-tip"><span id={id}>{label}</span>{tip && <InfoTip text={tip} />}</span>;
}
