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
  return players.map((person) => person.lives === undefined ? { ...person, lives } : person);
}

/** The game is decided when at most one of two or more Players is left. */
export function isGameOver(players: Array<Pick<Player, 'lives'>>): boolean {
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
