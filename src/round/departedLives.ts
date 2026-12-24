/**
 * Leaving a game with lives and joining it again gives none of them back. A Player is recognised by their phone or their
 * name; in a team game the lives belong to the team, so they are kept only when nobody is left in it to hold them.
 */
import type { DepartedLives, Player, RoomSnapshot } from '../domain';
import { nicknameKey } from '../game/nicknameFilter';
import { hasLives, teamLives } from './lives';

type Who = { nickname: string; device?: string; teamId?: string };

const samePlayer = (gone: DepartedLives, who: Who) =>
  (gone.device !== undefined && gone.device === who.device) ||
  (gone.nickname !== undefined && gone.nickname === nicknameKey(who.nickname));

/** Records still waiting for somebody to come back. */
const waiting = (snapshot: Pick<RoomSnapshot, 'departed'>) => (snapshot.departed ?? []).filter((gone) => gone.back === undefined);

/** The lives a team has left, counting a team everybody walked out of. */
export function teamLivesLeft(snapshot: Pick<RoomSnapshot, 'players' | 'departed'>, teamId: string): number | undefined {
  return teamLives(snapshot.players, teamId) ?? waiting(snapshot).find((gone) => gone.teamId === teamId)?.lives;
}

/**
 * `remaining` (the Room without the Player) keeping what they, or the team they emptied, had in `before`. `otherwise` is the
 * Players of `before` with the cancellation of its last question turned round, when that can still be done.
 */
export function withDepartedLives(before: RoomSnapshot, remaining: RoomSnapshot, playerId: string, otherwise?: Player[]): RoomSnapshot {
  const gone = before.players.find((person) => person.id === playerId);
  // A finished game keeps the Player on its podium: nothing is left to come back to.
  if (!gone || !hasLives(before) || remaining.players.some((person) => person.id === playerId)) return remaining;
  const departed = remaining.departed ?? [];
  const scored = before.review?.before[playerId] !== undefined;
  const flipTo = (lives: number | undefined, earlier: DepartedLives | undefined) =>
    scored && lives !== undefined ? { flip: { question: before.questionIndex, lives } } : earlier?.flip ? { flip: earlier.flip } : {};
  if (before.teamMode) {
    const { teamId } = gone;
    const lives = teamId === undefined ? undefined : teamLives(before.players, teamId);
    if (teamId === undefined || lives === undefined || teamLives(remaining.players, teamId) !== undefined) return remaining;
    // Teammates who were still waiting for their lives take over what the team had.
    const heir = remaining.players.find((person) => person.teamId === teamId);
    const record: DepartedLives = {
      teamId, lives,
      ...flipTo(otherwise && teamLives(otherwise, teamId), departed.find((entry) => entry.teamId === teamId)),
      ...(heir ? { back: heir.id } : {}),
    };
    return {
      ...remaining,
      players: remaining.players.map((person) => person.teamId === teamId ? { ...person, returningLives: lives } : person),
      departed: [...departed.filter((entry) => entry.teamId !== teamId), record],
    };
  }
  const lives = gone.lives ?? gone.returningLives;
  if (lives === undefined) return remaining;
  return {
    ...remaining,
    departed: [
      ...departed.filter((entry) => !samePlayer(entry, gone)),
      {
        nickname: nicknameKey(gone.nickname), ...(gone.device ? { device: gone.device } : {}), lives,
        ...flipTo(otherwise?.find((person) => person.id === playerId)?.lives, departed.find((entry) => entry.back === playerId)),
      },
    ],
  };
}

/**
 * The lives fields of somebody joining: none for a newcomer. Who has no lives left is out at once; otherwise the lives wait
 * for the next scoring, so that joining during a question costs nothing, as for anybody.
 */
export function joiningLives(snapshot: RoomSnapshot, who: Who): Pick<Player, 'lives' | 'returningLives'> {
  if (!hasLives(snapshot)) return {};
  const records = waiting(snapshot);
  const lives = snapshot.teamMode
    ? who.teamId !== undefined && teamLives(snapshot.players, who.teamId) === undefined ? teamLivesLeft(snapshot, who.teamId) : undefined
    // The phone says more than the name: somebody else may have taken it meanwhile.
    : (records.find((gone) => gone.device !== undefined && gone.device === who.device) ??
      records.find((gone) => samePlayer(gone, who)))?.lives;
  return lives === undefined ? {} : lives === 0 ? { lives } : { returningLives: lives };
}

/** Once somebody is back (or a team has a member again) the record has done its work, unless a correction may still change it. */
export function withoutDepartedRecord(snapshot: RoomSnapshot, joined: Player): RoomSnapshot {
  if (!snapshot.departed) return snapshot;
  const taken = (gone: DepartedLives) => gone.back === undefined && (snapshot.teamMode ? gone.teamId === joined.teamId : samePlayer(gone, joined));
  if (!snapshot.departed.some(taken)) return snapshot;
  return {
    ...snapshot,
    departed: snapshot.departed.flatMap((gone) => !taken(gone) ? [gone] : gone.flip ? [{ ...gone, back: joined.id }] : []),
  };
}

/** The last question was cancelled or restored: those who left after it was scored, back already or not, follow. */
export function flipDepartedLives(snapshot: RoomSnapshot): RoomSnapshot {
  const concerns = (gone: DepartedLives) => gone.flip?.question === snapshot.questionIndex;
  if (!snapshot.departed?.some(concerns)) return snapshot;
  const departed = snapshot.departed.map((gone) => concerns(gone) && gone.flip
    ? { ...gone, lives: gone.flip.lives, flip: { question: gone.flip.question, lives: gone.lives } }
    : gone);
  const players = snapshot.players.map((person) => {
    // Whoever was scored with the question is corrected with it; this is for those who joined since.
    if (snapshot.review?.before[person.id]) return person;
    const record = departed.find((gone) => concerns(gone) && gone.back !== undefined &&
      (snapshot.teamMode ? gone.teamId === person.teamId : gone.back === person.id));
    if (!record) return person;
    const { lives: _lives, returningLives: _returning, ...rest } = person;
    return record.lives === 0 ? { ...rest, lives: 0 } : { ...rest, returningLives: record.lives };
  });
  return { ...snapshot, departed, players };
}
