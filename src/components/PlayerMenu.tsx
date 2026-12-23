import type { Player } from '../domain';
import type { TranslationKey } from '../i18n';
import { ActionMenu } from '../ui/ActionMenu';

/** What the Host can do with a Player during a game, behind the Player's tile or row. */
export function PlayerMenu({ person, t, onKick }: { person: Pick<Player, 'id' | 'nickname'>; t: (key: TranslationKey, values?: Record<string, string | number>) => string; onKick: (playerId: string) => void }) {
  return <ActionMenu className="player-menu" triggerClass="player-menu-trigger" label={t('playerMenu', { name: person.nickname })}
    items={[{ label: t('kickPlayer'), icon: 'personRemove', danger: true, onSelect: () => onKick(person.id) }]} />;
}
