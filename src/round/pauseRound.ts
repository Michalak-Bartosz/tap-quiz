/**
 * The Host pausing the open question, as pure snapshot-to-snapshot functions. A pause freezes the clock: nothing is
 * accepted and nothing closes the question until it resumes, and resuming moves every point on the clock (start, end,
 * the answers already given) forward by the time lost, so the seconds left and everyone's reaction time stay what they were.
 */
import type { BuzzState, RoomSnapshot } from '../domain';
import { answerTimeoutAt, isAuctionOpen, renewAnswerTime } from './buzzRound';
import { isGettingReady } from './getReady';

/** Whether the Host can pause now: a timed question that is open, with no clip in progress and no buzzer attempt going on. */
export function canPause(snapshot: Pick<RoomSnapshot, 'phase' | 'startTime' | 'endsAt' | 'pausedAt' | 'audioClipActive' | 'clipPending' | 'buzz'>, now = Date.now()): boolean {
  return snapshot.phase === 'QUESTION_ACTIVE' && snapshot.endsAt !== undefined && snapshot.pausedAt === undefined && !isGettingReady(snapshot, now) &&
    !snapshot.audioClipActive && !snapshot.clipPending && !snapshot.buzz;
}

export function pauseRound(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  return canPause(snapshot, now) ? { ...snapshot, pausedAt: now } : snapshot;
}

/**
 * The Room coming back after the Host screen went away at `leftAt`: whatever was counting down (the question, an auction,
 * the time of whoever has the floor) comes back paused with what was left then, so phones can reconnect before the Host
 * resumes it. A question whose clip has yet to play already waits for the Host. The time of a spoken answer is only shown (the
 * Host's verdict closes it), so it needs no pause: it goes on with what was left.
 */
export function pauseForRestore(snapshot: RoomSnapshot, leftAt: number, now = Date.now()): RoomSnapshot {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.pausedAt !== undefined) return snapshot;
  const questionRuns = snapshot.endsAt !== undefined && !snapshot.clipPending && snapshot.buzz?.step !== 'HELD';
  if (questionRuns || isAuctionOpen(snapshot.buzz) || answerTimeoutAt(snapshot) !== null) return { ...snapshot, pausedAt: leftAt };
  const { buzz } = snapshot;
  if (buzz?.step !== 'HELD' || buzz.answerBy === undefined) return snapshot;
  return { ...snapshot, buzz: { ...buzz, answerBy: buzz.answerBy + Math.max(0, now - leftAt) } };
}

export function resumeRound(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.pausedAt === undefined) return snapshot;
  const lost = Math.max(0, now - snapshot.pausedAt);
  const { pausedAt: _paused, ...running } = snapshot;
  const resumed: RoomSnapshot = {
    ...running,
    ...(snapshot.startTime !== undefined ? { startTime: snapshot.startTime + lost } : {}),
    ...(snapshot.answerWindowStartTime !== undefined ? { answerWindowStartTime: snapshot.answerWindowStartTime + lost } : {}),
    ...(snapshot.endsAt !== undefined ? { endsAt: snapshot.endsAt + lost } : {}),
    ...(snapshot.buzz ? { buzz: shiftBuzz(snapshot.buzz, lost) } : {}),
    answers: shiftAnswers(snapshot.answers, lost),
  };
  // Whoever has the floor could not answer meanwhile: their time to answer starts again.
  return renewAnswerTime(resumed, now);
}

/** The answers already given, moved along with the clock, so that everyone's reaction time stays what it was. */
export function shiftAnswers(answers: RoomSnapshot['answers'], ms: number): NonNullable<RoomSnapshot['answers']> {
  return Object.fromEntries(Object.entries(answers ?? {}).map(([token, answer]) => [token, { ...answer, timestamp: answer.timestamp + ms }]));
}

/** Every moment the buzzer remembers, moved by the time the pause took. */
function shiftBuzz(buzz: BuzzState, lost: number): BuzzState {
  return {
    ...buzz,
    armedAt: buzz.armedAt + lost,
    ...(buzz.opensAt !== undefined ? { opensAt: buzz.opensAt + lost } : {}),
    ...(buzz.claimedAt !== undefined ? { claimedAt: buzz.claimedAt + lost } : {}),
    ...(buzz.falseStarts ? { falseStarts: Object.fromEntries(Object.entries(buzz.falseStarts).map(([id, until]) => [id, until + lost])) } : {}),
    ...(buzz.bid ? { bid: { ...buzz.bid, endsAt: buzz.bid.endsAt + lost } } : {}),
  };
}

type Clock = Pick<RoomSnapshot, 'startTime' | 'endsAt' | 'pausedAt'> & { buzz?: { step: 'ARMED' | 'HELD'; pausedMs?: number } };

/**
 * Whole seconds of a question clock that the buzzer has stopped: somebody has the floor, or a restarted clip is playing
 * before the clock runs on. Undefined while the clock is not stopped by the buzzer.
 */
export function stoppedSeconds({ buzz, endsAt }: Clock): number | undefined {
  if (buzz?.pausedMs === undefined || (buzz.step !== 'HELD' && endsAt !== undefined)) return undefined;
  return Math.ceil(buzz.pausedMs / 1000);
}

/**
 * Whole seconds left on the clock, frozen while the Host pauses or the buzzer holds it. A clock that has not started
 * yet shows its full limit: the countdown before the question ends READY_TOLERANCE_MS early (see getReady).
 */
export function secondsLeft(snapshot: Clock, now: number): number {
  const stopped = stoppedSeconds(snapshot);
  if (stopped !== undefined) return stopped;
  if (snapshot.endsAt === undefined) return 0;
  const from = Math.max(snapshot.pausedAt ?? now, snapshot.startTime ?? 0);
  return Math.max(0, Math.ceil((snapshot.endsAt - from) / 1000));
}
