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
 * A team plays on shared lives: it loses at most one life per question, however many of its members were wrong (otherwise a
 * big team would be out sooner than a small one), and every member has what is left. `before` and `after` are the Players at the start and the end of the round.
 */
export function shareTeamLives<T extends Pick<Player, 'id' | 'teamId' | 'lives'>>(before: Array<Pick<Player, 'id' | 'lives'>>, after: T[]): T[] {
  const livesBefore = (person: Pick<Player, 'id' | 'lives'>) => before.find((candidate) => candidate.id === person.id)?.lives ?? person.lives ?? 0;
  return after.map((person) => {
    if (!person.teamId) return person;
    const members = after.filter((member) => member.teamId === person.teamId);
    const lost = members.some((member) => (member.lives ?? 0) < livesBefore(member)) ? 1 : 0;
    const start = Math.max(...members.map(livesBefore));
    return { ...person, lives: Math.max(0, start - lost) };
  });
}

/** The lives a team has left (its members share them); undefined in a game without lives. */
export function teamLives(players: Array<Pick<Player, 'teamId' | 'lives'>>, teamId: string): number | undefined {
  const lives = players.flatMap((person) => person.teamId === teamId && person.lives !== undefined ? [person.lives] : []);
  return lives.length ? Math.max(...lives) : undefined;
}

/** The game is decided when at most one of two or more Players (or, in a team game, teams) is left. */
export function isGameOver(players: Array<Pick<Player, 'lives' | 'teamId'>>, byTeam = false): boolean {
  if (byTeam) {
    const teams = new Set(players.map((person) => person.teamId));
    return teams.size >= 2 && new Set(players.filter(isAlive).map((person) => person.teamId)).size <= 1;
  }
  return players.length >= 2 && players.filter(isAlive).length <= 1;
}

/**
 * The next Player to be asked: among those in the game and here, the one who has waited longest (never asked comes first).
 * It reads the round history and not the order of `players`, which is the ranking and changes after every question.
 */
export function nextAskedPlayer(snapshot: Pick<RoomSnapshot, 'players' | 'history'>): string | undefined {
  const inGame = snapshot.players.filter(isAlive);
  const here = inGame.filter((person) => person.connected);
  const lastAsked = new Map<string, number>();
  for (const { target, questionIndex } of snapshot.history ?? []) {
    if (target !== undefined) lastAsked.set(target, Math.max(questionIndex, lastAsked.get(target) ?? -1));
  }
  const waitingSince = (person: Player) => lastAsked.get(person.id) ?? -1;
  // Nobody connected (the Room is still coming back after a reload): anybody in the game can be asked.
  return (here.length > 0 ? here : inGame).reduce<Player | undefined>(
    (longest, person) => longest === undefined || waitingSince(person) < waitingSince(longest) ? person : longest, undefined)?.id;
}

/** Who the chooser can pick: every other Player still in the game and here. */
export function nominationChoices(players: Player[], chooserId: string): Player[] {
  return players.filter((person) => person.id !== chooserId && isAlive(person) && person.connected);
}
