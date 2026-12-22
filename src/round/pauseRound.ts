/**
 * The Host pausing the open question, as pure snapshot-to-snapshot functions. A pause freezes the clock: nothing is
 * accepted and nothing closes the question until it resumes, and resuming moves every point on the clock (start, end,
 * the answers already given) forward by the time lost, so the seconds left and everyone's reaction time stay what they were.
 */
import type { RoomSnapshot } from '../domain';
import { isGettingReady } from './getReady';

/** Whether the Host can pause now: a timed question that is open, with no clip in progress and no buzzer attempt going on. */
export function canPause(snapshot: Pick<RoomSnapshot, 'phase' | 'startTime' | 'endsAt' | 'pausedAt' | 'audioClipActive' | 'clipPending' | 'buzz'>, now = Date.now()): boolean {
  return snapshot.phase === 'QUESTION_ACTIVE' && snapshot.endsAt !== undefined && snapshot.pausedAt === undefined && !isGettingReady(snapshot, now) &&
    !snapshot.audioClipActive && !snapshot.clipPending && !snapshot.buzz;
}

export function pauseRound(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  return canPause(snapshot, now) ? { ...snapshot, pausedAt: now } : snapshot;
}

export function resumeRound(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.pausedAt === undefined) return snapshot;
  const lost = Math.max(0, now - snapshot.pausedAt);
  const { pausedAt: _paused, ...running } = snapshot;
  const shift = (value: number | undefined) => value === undefined ? undefined : value + lost;
  return {
    ...running,
    ...(snapshot.startTime !== undefined ? { startTime: snapshot.startTime + lost } : {}),
    ...(snapshot.answerWindowStartTime !== undefined ? { answerWindowStartTime: snapshot.answerWindowStartTime + lost } : {}),
    ...(snapshot.endsAt !== undefined ? { endsAt: shift(snapshot.endsAt) } : {}),
    answers: Object.fromEntries(Object.entries(snapshot.answers ?? {}).map(([token, answer]) =>
      [token, { ...answer, timestamp: answer.timestamp + lost }])),
  };
}

type Clock = Pick<RoomSnapshot, 'endsAt' | 'pausedAt'> & { buzz?: { step: 'ARMED' | 'HELD'; pausedMs?: number } };

/**
 * Whole seconds of a question clock that the buzzer has stopped: somebody has the floor, or a restarted clip is playing
 * before the clock runs on. Undefined while the clock is not stopped by the buzzer.
 */
export function stoppedSeconds({ buzz, endsAt }: Clock): number | undefined {
  if (buzz?.pausedMs === undefined || (buzz.step !== 'HELD' && endsAt !== undefined)) return undefined;
  return Math.ceil(buzz.pausedMs / 1000);
}

/** Whole seconds left on the clock, frozen while the Host pauses or the buzzer holds it. */
export function secondsLeft(snapshot: Clock, now: number): number {
  const stopped = stoppedSeconds(snapshot);
  if (stopped !== undefined) return stopped;
  if (snapshot.endsAt === undefined) return 0;
  return Math.max(0, Math.ceil((snapshot.endsAt - (snapshot.pausedAt ?? now)) / 1000));
}
