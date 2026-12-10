import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** Placeholder while a screen's code loads. It appears only after a short delay (CSS), so a fast load never flashes. */
export function ScreenSkeleton({ label }: { label: string }) {
  return (
    <main className="page screen-skeleton" role="status" aria-busy="true" aria-label={label}>
      <span className="skeleton-line skeleton-title" />
      <span className="skeleton-line skeleton-text" />
      <div className="skeleton-grid" aria-hidden="true">
        <span className="skeleton-block" /><span className="skeleton-block" /><span className="skeleton-block" />
      </div>
    </main>
  );
}

/** One quiet look for "nothing here": a dashed box with an icon, a title and an optional hint or action. */
export function EmptyState({ icon = 'info', title, hint, action, className = '' }: { icon?: IconName; title: string; hint?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={`empty-state ${className}`} role="status">
      <Icon name={icon} size="1.6em" />
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
