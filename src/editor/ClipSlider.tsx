import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatNumberText } from '../i18n/format';
import { formatClock } from '../media/mediaClip';
import { movedRange, shownRange, type ClipPart, type ClipRange } from './clipRange';
import type { EditorText } from './editorText';
import { formatTimeText } from './timeText';

type Props = {
  /** Length of the recording, in seconds. */
  duration: number;
  start: number;
  /** Undefined while the clip runs to the end of the recording. */
  end: number | undefined;
  /** Where the player stands. */
  now: number;
  tx: EditorText;
  /** A fragment the author has settled on: a finished drag or a key. */
  onChange: (part: ClipPart, range: ClipRange) => void;
  /** Lets the player follow the edge being moved; `settled` once it has stopped. */
  onSeek: (seconds: number, settled: boolean) => void;
};

/** A shorter move of the pointer is a tap. */
const DRAG_SLOP = 3;

type Drag = { pointer: number; part: ClipPart; x: number; from: number; range: ClipRange; next?: ClipRange; outside: boolean };

/** The recording as a line with the fragment on it: pull a handle to move one edge, pull between them to move both. */
export function ClipSlider({ duration, start, end, now, tx, onChange, onSeek }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** The fragment while it is being dragged: the quiz takes it once, when let go. */
  const [draft, setDraft] = useState<ClipRange | null>(null);
  const shown = draft ?? shownRange(start, end, duration);
  const percent = (seconds: number) => `${(Math.min(duration, Math.max(0, seconds)) / duration) * 100}%`;
  const edge = (part: ClipPart, range: ClipRange) => (part === 'end' ? range.end : range.start);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    const box = rail.current?.getBoundingClientRect();
    if (event.button !== 0 || !box?.width) return;
    let part = (event.target as Element).closest<HTMLElement>('[data-part]')?.dataset.part as ClipPart | undefined;
    const outside = !part;
    // A clip with no end has no length to carry along: only its start moves.
    part ??= 'move';
    if (part === 'move' && end === undefined) part = 'start';
    // Pressed beside the fragment, it goes there; a handle is pulled from where it is, without jumping to the finger.
    const from = outside ? ((event.clientX - box.left) / box.width) * duration : edge(part, shown);
    drag.current = { pointer: event.pointerId, part, x: event.clientX, from, range: shown, outside };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    const width = rail.current?.getBoundingClientRect().width;
    if (!held || held.pointer !== event.pointerId || !width) return;
    const by = event.clientX - held.x;
    if (!held.next && Math.abs(by) < DRAG_SLOP) return;
    held.next = movedRange(held.range, held.part, held.from + (by / width) * duration, duration);
    setDraft(held.next);
    onSeek(edge(held.part, held.next), false);
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.pointer !== event.pointerId) return;
    drag.current = null;
    setDraft(null);
    const next = held.next ?? (held.outside ? movedRange(held.range, held.part, held.from, duration) : undefined);
    // Pushed against an end it could not pass: nothing changed, and a clip with no end keeps having none.
    if (!next || (next.start === held.range.start && next.end === held.range.end)) return;
    onChange(held.part, next);
    onSeek(edge(held.part, next), true);
  };
  // The page scrolled instead, or the browser took the pointer away: nothing was chosen.
  const cancel = () => {
    if (!drag.current) return;
    drag.current = null;
    setDraft(null);
  };

  const key = (part: 'start' | 'end') => (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const value = edge(part, shown);
    const step = event.shiftKey ? 0.1 : 1;
    const to = ({ ArrowLeft: value - step, ArrowDown: value - step, ArrowRight: value + step, ArrowUp: value + step, PageDown: value - 10, PageUp: value + 10, Home: 0, End: duration } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = movedRange(shown, part, to, duration);
    if (edge(part, next) === value) return;
    onChange(part, next);
    onSeek(edge(part, next), true);
  };
  const handle = (part: 'start' | 'end') => (
    <div
      className={`clip-slider-handle is-${part}`}
      data-part={part}
      role="slider"
      tabIndex={0}
      aria-label={tx(part === 'start' ? 'trimHandleStart' : 'trimHandleEnd')}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration * 10) / 10}
      aria-valuenow={edge(part, shown)}
      aria-valuetext={formatTimeText(edge(part, shown), document.documentElement.lang)}
      style={{ left: percent(edge(part, shown)) }}
      onKeyDown={key(part)}
    />
  );

  return (
    <div className="clip-slider">
      <div className="clip-slider-track" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}>
        <div className="clip-slider-rail" ref={rail}>
          <div className="clip-slider-range" data-part="move" style={{ left: percent(shown.start), width: percent(shown.end - shown.start) }} />
          <span className="clip-slider-now" style={{ left: percent(now) }} aria-hidden="true" />
          {handle('start')}
          {handle('end')}
        </div>
      </div>
      <div className="clip-slider-scale">
        <span>{formatClock(0)}</span>
        <strong>{tx('trimRange', { from: formatClock(shown.start), to: formatClock(shown.end), length: formatNumberText(Math.round((shown.end - shown.start) * 10) / 10, document.documentElement.lang) })}</strong>
        <span>{formatClock(duration)}</span>
      </div>
      {/* The line can only draw what the recording holds, so a start typed or imported past its end is said in words. */}
      {start >= duration && <small className="form-error" role="alert">{tx('trimPastEnd')}</small>}
    </div>
  );
}
