import { useEffect, useState } from 'react';

const COLORS = ['#e8a33d', '#2f9e7a', '#d97957', '#5b7bd8', '#c9569a', '#f2d24b'];

/** Deterministic pseudo-random so pieces are stable across renders without storing state. */
const rand = (seed: number) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };

/** A short CSS-only confetti burst (compositor-friendly transforms, removed from the DOM afterwards). Hidden for reduced motion. */
export function Confetti({ count = 36, delayMs = 0 }: { count?: number; delayMs?: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setDone(true), delayMs + 4200);
    return () => window.clearTimeout(timer);
  }, [delayMs]);
  if (done) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{
          left: `${rand(i + 1) * 100}%`,
          background: COLORS[i % COLORS.length],
          animationDelay: `${delayMs + rand(i + 50) * 500}ms`,
          animationDuration: `${2200 + rand(i + 99) * 1600}ms`,
          ['--drift' as string]: `${(rand(i + 7) - 0.5) * 160}px`,
          ['--spin' as string]: `${(rand(i + 13) - 0.5) * 900}deg`,
        }} />
      ))}
    </div>
  );
}
