import { useState } from 'react';
import type { Player } from '../domain';
import type { TranslationKey } from '../i18n';
import type { HostButtons } from '../host/useHostButtons';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { useNotify } from '../ui/notify';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** A lobby Player's name and button: the mark of a held button and what the Host can do with it. */
export function RosterButton({ person, buttons, t }: { person: Player; buttons: HostButtons; t: Translate }) {
  const notify = useNotify();
  const [draft, setDraft] = useState<string | null>(null);
  const ready = buttons.status === 'ready';
  const save = () => {
    if (draft !== null && draft !== person.nickname && !buttons.rename(person.id, draft)) {
      notify.show({ tone: 'error', message: t('renameRefused') });
    }
    setDraft(null);
  };
  const trouble = person.button ? buttons.troubles.get(person.button) : undefined;
  const items: ActionMenuItem[] = [];
  if (person.noPhone) items.push({ label: t('renamePlayer'), icon: 'edit', onSelect: () => setDraft(person.nickname) });
  else {
    if (ready) items.push({ label: t(person.button ? 'changeButton' : 'assignButton'), icon: 'buzzer', onSelect: () => buttons.startPairing({ kind: 'assign', playerId: person.id }) });
    if (person.button) items.push({ label: t('removeButton'), icon: 'close', onSelect: () => buttons.remove(person.id) });
  }
  return (
    <>
      {draft === null ? <strong>{person.nickname}</strong> : <input className="roster-rename" aria-label={t('renamePlayer')} autoFocus
        value={draft} maxLength={20} onChange={(event) => setDraft(event.target.value)} onFocus={(event) => event.target.select()} onBlur={save}
        onKeyDown={(event) => { if (event.key === 'Enter') save(); else if (event.key === 'Escape') setDraft(null); }} />}
      {person.button && <span className="sr-only">{t('playerHasButton')}{trouble && `, ${t(trouble === 'low' ? 'buttonLow' : 'buttonSilent')}`}</span>}
      {/* The menu's trigger doubles as the mark of a held button, so a narrow tile keeps room for the name. */}
      {items.length > 0 && <ActionMenu className={`roster-button-menu${person.button ? ' is-held' : ''}${trouble ? ' is-troubled' : ''}`} triggerIcon={trouble ? 'warning' : 'buzzer'}
        label={t('buttonMenu', { name: person.nickname })} items={items} />}
    </>
  );
}
