import { type Player, type RoomSnapshot, type Team } from '../domain';
import { TEAM_PALETTE } from './constants';
import { teamLivesLeft } from '../round/departedLives';
import { isAlive } from '../round/lives';

export function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `team-${index + 1}`,
    name: TEAM_PALETTE[index].name,
    color: TEAM_PALETTE[index].color,
  }));
}

/**
 * Spreads players round-robin over the teams: alphabetically, or in a random order when `shuffle` is set. A team that has lost
 * all its lives stays as it is: balancing must not put anybody out of the game, nor bring anybody back.
 */
export function balancedTeamAssignments(
  snapshot: Pick<RoomSnapshot, 'players' | 'teams' | 'departed'>,
  shuffle = false,
): Map<string, string> {
  const players = snapshot.players.filter(isAlive);
  const open = snapshot.teams.filter((team) => teamLivesLeft(snapshot, team.id) !== 0);
  if (shuffle) {
    for (let index = players.length - 1; index > 0; index -= 1) {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      const swapIndex = random[0] % (index + 1);
      [players[index], players[swapIndex]] = [players[swapIndex], players[index]];
    }
  } else {
    players.sort((left, right) => left.nickname.localeCompare(right.nickname));
  }
  return new Map(players.map((person, index) => [person.id, open[index % open.length].id]));
}

/** Teams can be reshuffled only before a question starts: in the lobby or between rounds, never once the podium is decided. */
export function canEditTeams(snapshot: RoomSnapshot): boolean {
  return snapshot.teamMode && (snapshot.phase === 'LOBBY' || (snapshot.phase === 'ROUND_SUMMARY' && !snapshot.finalPodium));
}

/**
 * The players with the given team assignments applied (unknown teams ignored), or null when nobody changes team. With lives
 * a team shares them, so whoever moves takes what the new team had: a move cannot bring an eliminated team back.
 */
export function assignTeams(snapshot: RoomSnapshot, assignments: ReadonlyMap<string, string>): Player[] | null {
  const newTeam = (person: Player) => {
    const teamId = assignments.get(person.id);
    return teamId !== person.teamId && snapshot.teams.some((team) => team.id === teamId) ? teamId : undefined;
  };
  // A team nobody was in has no lives of its own: those who move into it together share the most that any of them brings.
  const brought = (teamId: string) => {
    const lives = snapshot.players.flatMap((person) => newTeam(person) === teamId ? person.lives ?? person.returningLives ?? [] : []);
    return lives.length ? Math.max(...lives) : undefined;
  };
  const players = snapshot.players.map((person) => {
    const teamId = newTeam(person);
    if (!teamId) return person;
    const lives = teamLivesLeft(snapshot, teamId) ?? brought(teamId);
    // Somebody still waiting for their lives gets the new team's with the next question.
    const shared = lives === undefined ? {} : person.lives === undefined ? { returningLives: lives } : { lives };
    return { ...person, teamId, ...shared };
  });
  return players.some((person, index) => person !== snapshot.players[index]) ? players : null;
}

/**
 * The Room with the given team assignments, or null when nobody changes team. A nomination only reaches another team, so one
 * that now stays within a team is dropped: the Host screen and the chooser's phone must not promise it.
 */
export function withTeamAssignments(snapshot: RoomSnapshot, assignments: ReadonlyMap<string, string>): RoomSnapshot | null {
  const players = assignTeams(snapshot, assignments);
  if (!players) return null;
  const { nextTarget, ...rest } = snapshot;
  const teamOf = (id: string | undefined) => players.find((person) => person.id === id)?.teamId;
  const stays = nextTarget !== undefined && teamOf(nextTarget) !== teamOf(snapshot.target);
  return { ...rest, players, ...(stays ? { nextTarget } : {}) };
}
