import type { ReactNode } from 'react';
import { InfoTip } from '../ui/InfoTip';

/**
 * A labelled editor field with its "i" tip beside the label. The tip sits next to the label rather than inside it, so the
 * field keeps a clean accessible name; `id` must be the id of the control in `children`.
 */
export function TipField({ id, label, tip, className = '', children }: { id: string; label: ReactNode; tip?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`tip-field ${className}`.trim()}>
      <span className="tip-field-head"><label htmlFor={id}>{label}</label>{tip && <InfoTip text={tip} />}</span>
      {children}
    </div>
  );
}
