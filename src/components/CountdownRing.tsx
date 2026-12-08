/** Circular countdown: the arc drains linearly and turns red in the last seconds. Purely decorative (the number is the accessible text). */
export function CountdownRing({ value, total, urgentAt = 5 }: { value: number; total: number; urgentAt?: number }) {
  const fraction = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0;
  return (
    <svg className={`countdown-ring ${value <= urgentAt ? 'urgent' : ''}`} viewBox="0 0 80 80" aria-hidden="true" focusable="false">
      <circle className="countdown-ring-track" cx="40" cy="40" r="36" pathLength={1} />
      <circle className="countdown-ring-arc" cx="40" cy="40" r="36" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - fraction} />
    </svg>
  );
}
