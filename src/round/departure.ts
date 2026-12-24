/**
 * What a Player who is gone (kicked, or left) takes with them from the open question, as a pure function: the floor, the
 * winning bid or being the one asked. Without this the question waits for somebody who can no longer answer.
 */
import type { RoomSnapshot } from '../domain';
import { isBuzzRoundDecided, releaseFloor, withdrawBid } from './buzzRound';
import { isGettingReady } from './getReady';
import { pickTarget } from './singleRound';

/** `snapshot` is the Room already without the Player `playerId`. */
export function releaseDeparted(snapshot: RoomSnapshot, playerId: string, now: number): RoomSnapshot {
  if (snapshot.phase !== 'QUESTION_ACTIVE') return snapshot;
  // A paused clock is read from the moment of the pause: resuming adds the time since then.
  const from = snapshot.pausedAt ?? now;
  if (snapshot.buzz?.holder === playerId) return releaseFloor(snapshot, from);
  if (snapshot.buzz) return withdrawBid(snapshot, playerId, from);
  return snapshot.target === playerId ? askSomebodyElse(snapshot, now) : snapshot;
}

/**
 * Whether the removal left a buzzer question with nothing to decide (nobody who may still buzz in, or one side left standing):
 * the round then ends, as after the last wrong answer. `before` still has the Player, `after` is the released Room.
 */
export function endsRound(before: RoomSnapshot, after: RoomSnapshot): boolean {
  return after.phase === 'QUESTION_ACTIVE' && after.buzz?.step === 'ARMED' && isBuzzRoundDecided(after) && !isBuzzRoundDecided(before);
}

/** The one asked is gone: the next in turn answers, with the whole time limit. With nobody left the question just runs out. */
function askSomebodyElse(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  const target = pickTarget(snapshot);
  if (!target) return snapshot;
  const next = { ...snapshot, target };
  // Before the clock runs (a clip, or "get ready") there is no time to give back.
  if (snapshot.endsAt === undefined || snapshot.audioClipActive || isGettingReady(snapshot, now)) return next;
  const from = snapshot.pausedAt ?? now;
  return { ...next, answerWindowStartTime: from, endsAt: from + snapshot.quiz.questions[snapshot.questionIndex].timeLimit * 1000 };
}
