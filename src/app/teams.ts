import { type Player, type Team } from '../domain';
import { TEAM_PALETTE } from './constants';

export function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `team-${index + 1}`,
    name: TEAM_PALETTE[index].name,
    color: TEAM_PALETTE[index].color,
  }));
}

/** Spreads players round-robin over the teams: alphabetically, or in a random order when `shuffle` is set. */
export function balancedTeamAssignments(
  allPlayers: readonly Player[],
  teams: readonly Team[],
  shuffle = false,
): Map<string, string> {
  const players = [...allPlayers];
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
  return new Map(players.map((person, index) => [person.id, teams[index % teams.length].id]));
}
