/**
 * "1 z 10": a knockout where every question goes to one Player at a time, a wrong or missing answer costs a life, and the last
 * Player standing wins. These are the pure rules; the Host hook decides when they apply.
 */
import type { Player, RoomSnapshot } from '../domain';
import type { RoomOptions } from '../roomOptions';

export function isOneOfTen(snapshot: { options?: Pick<RoomOptions, 'format'> }): boolean {
  return snapshot.options?.format === 'oneOfTen';
}

/** Whether this Player is still in the game (a classic game has no lives, so everybody is). */
export function isAlive(player: Pick<Player, 'lives'>): boolean {
  return player.lives === undefined || player.lives > 0;
}

/** Everybody starts a "1 z 10" game with the same number of lives; Players who joined later get them when the next question opens. */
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

/** Whether the Player just asked may pick who is next: only after a correct answer, while the game goes on and the Host allows it. */
export function mayNominate(snapshot: Pick<RoomSnapshot, 'players' | 'target' | 'phase' | 'options' | 'finalPodium'>, playerId: string): boolean {
  if (!isOneOfTen(snapshot) || snapshot.options?.nominate === false || snapshot.phase !== 'ROUND_SUMMARY' || snapshot.finalPodium) return false;
  if (snapshot.target !== playerId) return false;
  const person = snapshot.players.find((candidate) => candidate.id === playerId);
  return person !== undefined && person.lastCorrect === true && isAlive(person);
}

/** Who the chooser can pick: every other Player still in the game and here. */
export function nominationChoices(players: Player[], chooserId: string): Player[] {
  return players.filter((person) => person.id !== chooserId && isAlive(person) && person.connected);
}
