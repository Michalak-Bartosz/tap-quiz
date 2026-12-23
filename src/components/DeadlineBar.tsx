import { useMemo, type CSSProperties } from 'react';

const URGENT_MS = 5000;

/**
 * A bar that drains until `deadline` (this device's clock) out of `totalMs`, and turns red for the last seconds.
 * Without `totalMs` the bar starts full at what is left when it first shows. Decorative: the seconds beside it are the text.
 */
export function DeadlineBar({ deadline, totalMs }: { deadline: number; totalMs?: number }) {
  // Fixed per deadline, so a later render neither restarts nor jumps the animation.
  const style = useMemo(() => {
    const left = Math.max(0, deadline - Date.now());
    const total = Math.max(1, totalMs ?? left);
    return {
      '--deadline-total': `${total}ms`,
      '--deadline-gone': `${Math.min(left, total) - total}ms`,
      '--deadline-urgent': `${left - URGENT_MS}ms`,
    } as CSSProperties;
  }, [deadline, totalMs]);
  // The key restarts both animations when the deadline moves.
  return <span key={deadline} className="deadline-bar" style={style} aria-hidden="true"><span /></span>;
}
