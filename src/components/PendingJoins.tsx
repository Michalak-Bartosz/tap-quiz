import type { PendingJoin } from '../domain';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Decide = { onApprove: (id: string) => void; onReject: (id: string) => void; t: Translate };

function Row({ person, onApprove, onReject, t }: Decide & { person: PendingJoin }) {
  return (
    <div className="pending-join">
      <strong>{person.nickname}</strong>
      <button type="button" className="button button-quiet" onClick={() => onReject(person.id)}>{t('rejectJoin')}</button>
      <button type="button" className="button button-primary" onClick={() => onApprove(person.id)}>{t('approveJoin')}</button>
    </div>
  );
}

/**
 * Who waits for the Host's approval. In the lobby everybody is listed; once the game runs the screen is full, so it is one
 * row in the heading: the first in the queue, the next one taking their place.
 */
export function PendingJoins({ joins, compact, ...decide }: Decide & { joins: PendingJoin[]; compact: boolean }) {
  const { onApprove, t } = decide;
  if (joins.length === 0) return null;
  return (
    <div className="pending-joins" data-compact={compact || undefined} role="region" aria-label={t('pendingJoinsTitle')}>
      <div className="pending-joins-head"><h3>{t('pendingJoinsTitle')} ({joins.length})</h3>
        {joins.length > 1 && <button type="button" className="text-button" onClick={() => joins.forEach((person) => onApprove(person.id))}>{t('approveAllJoins')}</button>}</div>
      {(compact ? joins.slice(0, 1) : joins).map((person) => <Row key={person.id} person={person} {...decide} />)}
    </div>
  );
}
