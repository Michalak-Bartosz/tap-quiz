import { useState, type ReactNode } from 'react';
import type { Player } from '../domain';
import type { TranslationKey } from '../i18n';
import type { HostButtons } from '../host/useHostButtons';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Icon } from '../ui/Icon';
import { useNotify } from '../ui/notify';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/**
 * A lobby Player's name, state and actions. With physical buttons in play the actions of a tile are in one menu, beside the
 * button's own "show yourself"; otherwise there is only removing the Player.
 */
export function RosterButton({ person, buttons, t, onKick, extra, children }: {
  person: Player; buttons: HostButtons; t: Translate; onKick: (playerId: string) => void;
  /** Actions of the surrounding list, before the Player's own. */
  extra?: ReactNode;
  /** The connection state, shown between the name and the actions. */
  children: ReactNode;
}) {
  const notify = useNotify();
  const [draft, setDraft] = useState<string | null>(null);
  /** Counts the presses of "identify", to play its pulse again. */
  const [shown, setShown] = useState(0);
  const ready = buttons.status === 'ready';
  const startRename = () => setDraft(person.nickname);
  const save = () => {
    if (draft !== null && draft !== person.nickname && !buttons.rename(person.id, draft)) {
      notify.show({ tone: 'error', message: t('renameRefused') });
    }
    setDraft(null);
  };
  const identify = () => { buttons.identify(person.id); setShown((count) => count + 1); };
  const trouble = person.button ? buttons.troubles.get(person.button) : undefined;
  const canIdentify = ready && Boolean(person.button);
  const items: ActionMenuItem[] = [];
  if (person.noPhone) items.push({ label: t('renamePlayer'), icon: 'edit', onSelect: startRename });
  else {
    if (ready) items.push({ label: t(person.button ? 'changeButton' : 'assignButton'), icon: 'buzzer', onSelect: () => buttons.startPairing({ kind: 'assign', playerId: person.id }) });
    if (person.button) items.push({ label: t('removeButton'), icon: 'close', onSelect: () => buttons.remove(person.id) });
  }
  const menu = items.length > 0;
  if (menu) items.push({ label: t('kickPlayer'), icon: 'personRemove', danger: true, onSelect: () => onKick(person.id) });
  return (
    <>
      {draft !== null ? <input className="roster-rename" aria-label={t('renamePlayer')} autoFocus
        value={draft} maxLength={20} onChange={(event) => setDraft(event.target.value)} onFocus={(event) => event.target.select()} onBlur={save}
        onKeyDown={(event) => { if (event.key === 'Enter') save(); else if (event.key === 'Escape') setDraft(null); }} />
        : <strong>{person.noPhone
          ? <button type="button" className="roster-name" title={t('renamePlayer')} onClick={startRename}>{person.nickname} <Icon name="edit" size="1em" /></button>
          : person.nickname}</strong>}
      {person.button && <span className="sr-only">{t('playerHasButton')}{trouble && `, ${t(trouble === 'low' ? 'buttonLow' : 'buttonSilent')}`}</span>}
      {children}
      <span className={`roster-actions${menu ? ' has-menu' : ''}`}>
        {extra}
        {canIdentify && <button type="button" className={`icon-button roster-identify${trouble ? ' is-troubled' : ''}`} aria-label={t('identifyButton', { name: person.nickname })} title={t('identifyButton', { name: person.nickname })} onClick={identify}>
          <span key={shown} className={shown ? 'is-blinking' : undefined}><Icon name={trouble ? 'warning' : 'sparkle'} /></span>
        </button>}
        {menu
          ? <ActionMenu className="roster-menu" label={t('playerMenu', { name: person.nickname })} items={items} />
          : <button type="button" className="icon-button danger" aria-label={`${t('kickPlayer')}: ${person.nickname}`} title={t('kickPlayer')} onClick={() => onKick(person.id)}><Icon name="personRemove" /></button>}
      </span>
    </>
  );
}
