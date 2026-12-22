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

/** Whole seconds left on the clock, frozen at the moment of the pause while paused. */
export function secondsLeft(snapshot: Pick<RoomSnapshot, 'endsAt' | 'pausedAt'>, now: number): number {
  if (snapshot.endsAt === undefined) return 0;
  return Math.max(0, Math.ceil((snapshot.endsAt - (snapshot.pausedAt ?? now)) / 1000));
}
