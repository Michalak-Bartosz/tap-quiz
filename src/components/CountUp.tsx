import { useEffect, useState } from 'react';
import { prefersStillness } from '../ui/motion';
import type { Locale } from '../i18n';

const DURATION_MS = 900;

/** A score that runs up from zero once, after `delayMs`. With reduced motion it is there at once. */
export function CountUp({ value, delayMs, locale }: { value: number; delayMs: number; locale: Locale }) {
  const [shown, setShown] = useState(() => (prefersStillness() ? value : 0));
  useEffect(() => {
    if (prefersStillness()) { setShown(value); return; }
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const part = Math.min(1, Math.max(0, (now - start - delayMs) / DURATION_MS));
      setShown(Math.round(value * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A hidden tab gets no frames: the final score must not depend on them.
    const settle = window.setTimeout(() => setShown(value), delayMs + DURATION_MS + 100);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(settle); };
  }, [value, delayMs]);
  return <>{new Intl.NumberFormat(locale).format(shown)}</>;
}
