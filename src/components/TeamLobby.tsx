import { nicknameInitial } from '../game/nicknameFilter';
import type { Player, Team } from '../domain';
import { formatPlayerCount, type Locale, type TranslationKey } from '../i18n';
import { teamLabel } from '../i18n/teamNames';
import { ActionMenu } from '../ui/ActionMenu';
import { Icon } from '../ui/Icon';
import type { HostButtons } from '../host/useHostButtons';
import { RosterButton } from './RosterButton';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** Team-mode lobby on the Host: one tile per team with its players inside, so a team's size is visible at a glance. */
export function TeamLobby({ players, teams, locale, t, buttons, onMove, onKick }: {
  players: Player[];
  teams: Team[];
  locale: Locale;
  t: Translate;
  buttons: HostButtons;
  onMove: (playerId: string, teamId: string) => void;
  onKick: (playerId: string) => void;
}) {
  const known = new Set(teams.map((team) => team.id));
  const groups: Array<{ team: Team | null; members: Player[] }> = teams.map((team) => ({ team, members: players.filter((person) => person.teamId === team.id) }));
  const stray = players.filter((person) => !person.teamId || !known.has(person.teamId));
  if (stray.length > 0) groups.push({ team: null, members: stray });
  return (
    <div className="team-lobby">
      {groups.map(({ team, members }) => (
        <section key={team?.id ?? 'none'} className="team-tile" style={team ? { ['--team-color' as string]: team.color } : undefined} aria-label={teamLabel(team, locale) ?? t('teamUnassigned')}>
          <header>
            <span className="team-tile-swatch" aria-hidden="true" />
            <h3>{teamLabel(team, locale) ?? t('teamUnassigned')}</h3>
            <span className="team-tile-count">{formatPlayerCount(members.length, locale)}</span>
          </header>
          {members.length === 0 ? <p className="team-tile-empty">{t('teamEmpty')}</p> : (
            <ul>
              {members.map((person) => (
                <li key={person.id} className="roster-player">
                  <span className="avatar team-tile-avatar" aria-hidden="true">{nicknameInitial(person.nickname)}</span>
                  <RosterButton person={person} buttons={buttons} t={t} />
                  <span className="connection-state" title={person.connected ? t('here') : t('away')}>
                    {person.connected ? <><Icon name="dot" size="1em" /><span className="sr-only"> {t('here')}</span></> : <><Icon name="dotOutline" size="1em" /><span className="sr-only"> {t('away')}</span></>}
                  </span>
                  <span className="team-tile-actions">
                    <ActionMenu className="team-move" triggerIcon="group" label={t('movePlayerToTeam', { name: person.nickname })}
                      items={teams.filter((other) => other.id !== team?.id).map((other) => ({
                        label: teamLabel(other, locale) ?? other.name,
                        ariaLabel: `${t('movePlayerToTeam', { name: person.nickname })}: ${teamLabel(other, locale)}`,
                        onSelect: () => onMove(person.id, other.id),
                      }))} />
                    <button className="icon-button danger" aria-label={`${t('kickPlayer')}: ${person.nickname}`} title={t('kickPlayer')} onClick={() => onKick(person.id)}><Icon name="personRemove" /></button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
