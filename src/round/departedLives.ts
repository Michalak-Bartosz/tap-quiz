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

/** The lives a team has left, counting a team everybody walked out of. */
export function teamLivesLeft(snapshot: Pick<RoomSnapshot, 'players' | 'departed'>, teamId: string): number | undefined {
  return teamLives(snapshot.players, teamId) ?? snapshot.departed?.find((gone) => gone.teamId === teamId)?.lives;
}

/** `remaining` (the Room without the Player) keeping what they, or the team they emptied, had in `before`. */
export function withDepartedLives(before: RoomSnapshot, remaining: RoomSnapshot, playerId: string): RoomSnapshot {
  const gone = before.players.find((person) => person.id === playerId);
  // A finished game keeps the Player on its podium: nothing is left to come back to.
  if (!gone || !hasLives(before) || remaining.players.some((person) => person.id === playerId)) return remaining;
  if (before.teamMode) {
    const { teamId } = gone;
    const lives = teamId === undefined ? undefined : teamLives(before.players, teamId);
    if (teamId === undefined || lives === undefined || teamLives(remaining.players, teamId) !== undefined) return remaining;
    // Teammates who were still waiting for their lives take over what the team had.
    if (remaining.players.some((person) => person.teamId === teamId)) {
      return { ...remaining, players: remaining.players.map((person) => person.teamId === teamId ? { ...person, returningLives: lives } : person) };
    }
    return { ...remaining, departed: [...(remaining.departed ?? []).filter((entry) => entry.teamId !== teamId), { teamId, lives }] };
  }
  const lives = gone.lives ?? gone.returningLives;
  if (lives === undefined) return remaining;
  return {
    ...remaining,
    departed: [
      ...(remaining.departed ?? []).filter((entry) => !samePlayer(entry, gone)),
      { nickname: nicknameKey(gone.nickname), ...(gone.device ? { device: gone.device } : {}), lives },
    ],
  };
}

/**
 * The lives fields of somebody joining: none for a newcomer. Who has no lives left is out at once; otherwise the lives wait
 * for the next scoring, so that joining during a question costs nothing, as for anybody.
 */
export function joiningLives(snapshot: RoomSnapshot, who: Who): Pick<Player, 'lives' | 'returningLives'> {
  const lives = !hasLives(snapshot) ? undefined
    : snapshot.teamMode
      ? who.teamId !== undefined && teamLives(snapshot.players, who.teamId) === undefined ? teamLivesLeft(snapshot, who.teamId) : undefined
      // The phone says more than the name: somebody else may have taken it meanwhile.
      : (snapshot.departed?.find((gone) => gone.device !== undefined && gone.device === who.device) ??
        snapshot.departed?.find((gone) => samePlayer(gone, who)))?.lives;
  return lives === undefined ? {} : lives === 0 ? { lives } : { returningLives: lives };
}

/** Once somebody is back (or a team has a member again) the record has done its work. */
export function withoutDepartedRecord(snapshot: RoomSnapshot, joined: Player): RoomSnapshot {
  if (!snapshot.departed) return snapshot;
  const departed = snapshot.departed.filter((gone) => snapshot.teamMode ? gone.teamId !== joined.teamId : !samePlayer(gone, joined));
  return departed.length === snapshot.departed.length ? snapshot : { ...snapshot, departed };
}
