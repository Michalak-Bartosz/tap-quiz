/**
 * When the open question must close, as pure functions of the Room: the deadline plus the grace of the Players still to
 * answer, and the early end after the last connected Player has answered. The Host hook schedules one timer for the
 * earlier of the two.
 */
import type { RoomSnapshot } from '../domain';
import { AUTO_END_DELAY_MS, autoEndDelayMs, everyActivePlayerAnswered } from '../game/roomSnapshots';
import { spokenTarget } from './spoken';

/**
 * The time (ms) at which the question closes because its time ran out: the deadline plus `graceMs`, so a late-arriving
 * answer can still be recorded. Null while there is no deadline yet or a clip still plays (the deadline is then only a forecast).
 */
export function deadlineCloseAt(snapshot: Pick<RoomSnapshot, 'phase' | 'endsAt' | 'audioClipActive' | 'buzz' | 'pausedAt'> & Partial<Pick<RoomSnapshot, 'target' | 'players'>>, graceMs: number): number | null {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.endsAt === undefined || snapshot.audioClipActive || snapshot.pausedAt !== undefined) return null;
  // Somebody has the floor: the question waits for the Host's verdict instead of running out under them.
  if (snapshot.buzz?.step === 'HELD') return null;
  // The same for a Player asked aloud: the time running out is a signal, the Host's verdict decides.
  if (spokenTarget(snapshot)) return null;
  return snapshot.endsAt + Math.max(0, graceMs);
}

/**
 * The time (ms) at which the question closes early because every connected Player has answered, or null when it cannot.
 * The pause is capped by the time left, so it only ever brings the end closer.
 */
export function autoEndCloseAt(
  snapshot: Pick<RoomSnapshot, 'phase' | 'players' | 'answers' | 'options' | 'audioClipActive' | 'clipPending' | 'endsAt' | 'buzz' | 'target' | 'pausedAt'>,
  now: number,
  delayMs = AUTO_END_DELAY_MS,
): number | null {
  // A buzzer question ends on the Host's verdict or its deadline, never because everybody "answered".
  if (snapshot.buzz || snapshot.pausedAt !== undefined || !everyActivePlayerAnswered(snapshot)) return null;
  return now + autoEndDelayMs(now, snapshot.endsAt, delayMs);
}
