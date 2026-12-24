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

/**
 * Everybody starts a game with lives with the same number of lives. Who joins a game under way shares the lives their team
 * has left, or has their own again after coming back; a newcomer gets what the weakest Player still in the game has, so
 * that joining late never wins by itself.
 */
export function withStartingLives(players: Player[], lives: number): Player[] {
  const stillIn = players.flatMap((person) => person.lives ? [person.lives] : []);
  const newcomer = stillIn.length ? Math.min(...stillIn) : lives;
  return players.map((person) => person.lives === undefined
    ? { ...person, lives: (person.teamId === undefined ? undefined : teamLives(players, person.teamId)) ?? person.returningLives ?? newcomer }
    : person);
}

/**
 * A team plays on shared lives: it loses at most one life per question, and every member has what is left. `before` and `after`
 * are the Players at the start and the end of the round. Teams may differ in size, so what costs the life must not punish the
 * bigger one: with 'majority' (a question the members answered) more than half of those who played must have missed; with
 * 'any' (the buzzer, where going for it is the team's own choice) one wrong answer is enough.
 */
export function shareTeamLives<T extends Pick<Player, 'id' | 'teamId' | 'lives' | 'lastCorrect'>>(before: Array<Pick<Player, 'id' | 'lives'>>, after: T[], cost: 'any' | 'majority' = 'any'): T[] {
  const livesBefore = (person: Pick<Player, 'id' | 'lives'>) => before.find((candidate) => candidate.id === person.id)?.lives ?? person.lives ?? 0;
  return after.map((person) => {
    if (!person.teamId) return person;
    const members = after.filter((member) => member.teamId === person.teamId);
    const missed = cost === 'majority'
      ? members.filter((member) => member.lastCorrect === false).length * 2 > members.filter((member) => member.lastCorrect !== undefined).length
      : members.some((member) => (member.lives ?? 0) < livesBefore(member));
    const lost = missed ? 1 : 0;
    const start = Math.max(...members.map(livesBefore));
    return { ...person, lives: Math.max(0, start - lost) };
  });
}

/** The lives a team has left (its members share them); undefined in a game without lives. */
export function teamLives(players: ReadonlyArray<Pick<Player, 'teamId' | 'lives' | 'returningLives'>>, teamId: string): number | undefined {
  const lives = players.flatMap((person) => {
    const left = person.teamId === teamId ? person.lives ?? person.returningLives : undefined;
    return left === undefined ? [] : [left];
  });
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

type Turns = Pick<RoomSnapshot, 'players' | 'history'> & Partial<Pick<RoomSnapshot, 'teamMode'>>;

/** The last question each Player was asked, from the round history: the order of `players` is the ranking and changes after every question. */
function lastAskedAt(history: Turns['history']): (person: Player) => number {
  const asked = new Map<string, number>();
  for (const { target, questionIndex } of history ?? []) {
    if (target !== undefined) asked.set(target, Math.max(questionIndex, asked.get(target) ?? -1));
  }
  return (person) => asked.get(person.id) ?? -1;
}

/**
 * Who can be asked next: those in the game and here. In a team game only the team that has waited longest, so teams take turns
 * whatever their sizes.
 */
export function askable({ players, history, teamMode }: Turns): Player[] {
  const inGame = players.filter(isAlive);
  const here = inGame.filter((person) => person.connected);
  // Nobody connected (the Room is still coming back after a reload): anybody in the game can be asked.
  const pool = here.length > 0 ? here : inGame;
  if (!teamMode) return pool;
  const askedAt = lastAskedAt(history);
  const teamAskedAt = (teamId: string | undefined) => Math.max(...players.filter((person) => person.teamId === teamId).map(askedAt));
  const next = pool.reduce<Player | undefined>(
    (longest, person) => longest === undefined || teamAskedAt(person.teamId) < teamAskedAt(longest.teamId) ? person : longest, undefined);
  return pool.filter((person) => person.teamId === next?.teamId);
}

/** The next Player to be asked: of those who can be, the one who has waited longest (never asked comes first). */
export function nextAskedPlayer(snapshot: Turns): string | undefined {
  const askedAt = lastAskedAt(snapshot.history);
  return askable(snapshot).reduce<Player | undefined>(
    (longest, person) => longest === undefined || askedAt(person) < askedAt(longest) ? person : longest, undefined)?.id;
}

/** Who the chooser can pick: every other Player still in the game and here; in a team game only those of other teams. */
export function nominationChoices(players: Player[], chooserId: string): Player[] {
  const team = players.find((person) => person.id === chooserId)?.teamId;
  return players.filter((person) => person.id !== chooserId && (team === undefined || person.teamId !== team) && isAlive(person) && person.connected);
}
