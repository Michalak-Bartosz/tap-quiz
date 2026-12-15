/**
 * Lives and elimination: with lives on, a wrong or missing answer costs a life, a Player without any watches, and the game is
 * decided when one Player is left. These are the pure rules; the Host hook decides when they apply.
 */
import type { Player, RoomSnapshot } from '../domain';

/** Whether the Room plays with lives: a Player who runs out of them is out of the game. */
export function hasLives(snapshot: { options?: { lives?: number } }): boolean {
  return (snapshot.options?.lives ?? 0) > 0;
}

/** Whether this Player is still in the game (a classic game has no lives, so everybody is). */
export function isAlive(player: Pick<Player, 'lives'>): boolean {
  return player.lives === undefined || player.lives > 0;
}

/** Everybody starts a game with lives with the same number of lives; Players who joined later get them when the next question opens. */
export function withStartingLives(players: Player[], lives: number): Player[] {
  // A Player who joins a team in the middle of the game shares the lives the team has left.
  const teamLives = (teamId: string | undefined) => teamId === undefined ? undefined : players.find((member) => member.teamId === teamId && member.lives !== undefined)?.lives;
  return players.map((person) => person.lives === undefined ? { ...person, lives: teamLives(person.teamId) ?? lives } : person);
}

/**
 * A team plays on shared lives: whatever its members lost this round comes off the team's lives, and every member has what is
 * left. `before` and `after` are the Players at the start and the end of the round.
 */
export function shareTeamLives<T extends Pick<Player, 'id' | 'teamId' | 'lives'>>(before: Array<Pick<Player, 'id' | 'lives'>>, after: T[]): T[] {
  const livesBefore = (person: Pick<Player, 'id' | 'lives'>) => before.find((candidate) => candidate.id === person.id)?.lives ?? person.lives ?? 0;
  return after.map((person) => {
    if (!person.teamId) return person;
    const members = after.filter((member) => member.teamId === person.teamId);
    const lost = members.reduce((sum, member) => sum + Math.max(0, livesBefore(member) - (member.lives ?? 0)), 0);
    const start = Math.max(...members.map(livesBefore));
    return { ...person, lives: Math.max(0, start - lost) };
  });
}

/** The game is decided when at most one of two or more Players (or, in a team game, teams) is left. */
export function isGameOver(players: Array<Pick<Player, 'lives' | 'teamId'>>, byTeam = false): boolean {
  if (byTeam) {
    const teams = new Set(players.map((person) => person.teamId));
    return teams.size >= 2 && new Set(players.filter(isAlive).map((person) => person.teamId)).size <= 1;
  }
  return players.length >= 2 && players.filter(isAlive).length <= 1;
}

/** The next Player to be asked: the one after the previous target who is alive and here; the first one for the first question. */
export function nextAskedPlayer(snapshot: Pick<RoomSnapshot, 'players' | 'target'>): string | undefined {
  const pool = snapshot.players.filter((person) => isAlive(person) && person.connected);
  const eligible = pool.length > 0 ? pool : snapshot.players.filter(isAlive);
  if (eligible.length === 0) return undefined;
  const order = snapshot.players;
  const previous = order.findIndex((person) => person.id === snapshot.target);
  for (let step = 1; step <= order.length; step += 1) {
    const candidate = order[(previous + step + order.length) % order.length];
    if (eligible.some((person) => person.id === candidate.id)) return candidate.id;
  }
  return eligible[0].id;
}

/** Who the chooser can pick: every other Player still in the game and here. */
export function nominationChoices(players: Player[], chooserId: string): Player[] {
  return players.filter((person) => person.id !== chooserId && isAlive(person) && person.connected);
}
