/** True when the system asks for reduced motion: animations, sounds timed to them and smooth scrolling skip ahead. */
export function prefersStillness(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
