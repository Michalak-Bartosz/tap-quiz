/**
 * The "get ready" countdown before a question: the question is opened with its clock starting a few seconds from now,
 * and until then Host and phones show 3-2-1 instead of the question. There is no extra phase and no extra field: the
 * start time simply lies in the future, so the deadline, the reaction times and the buzzer all follow from it.
 */
import type { RoomSnapshot } from '../domain';

/** How long the "get ready" countdown runs. */
export const READY_LEAD_MS = 3000;
/** An answer that arrives this much before the start still counts (the phone's idea of the Host's clock is not exact). */
export const READY_TOLERANCE_MS = 400;

/** The lead the Room's rules ask for before a question. */
export function readyLeadMs(options: Pick<NonNullable<RoomSnapshot['options']>, 'getReady'> | undefined): number {
  return options?.getReady === false ? 0 : READY_LEAD_MS;
}

/**
 * Whole seconds left of the "get ready" countdown at `now` (the Host's clock), or 0 once the question has started.
 * The last READY_TOLERANCE_MS count as started, so a phone whose idea of the Host's clock is slightly off never shows
 * a stray "1" for a question that opens without a countdown.
 */
export function readySecondsLeft(snapshot: { phase?: string; startTime?: number; pausedAt?: number }, now: number): number {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.startTime === undefined) return 0;
  // A paused countdown stands where it was.
  const left = snapshot.startTime - (snapshot.pausedAt ?? now);
  return left <= READY_TOLERANCE_MS ? 0 : Math.ceil(left / 1000);
}

/** Whether answers are not accepted yet because the "get ready" countdown still runs. */
export function isGettingReady(snapshot: { phase?: string; startTime?: number; pausedAt?: number }, now: number): boolean {
  return readySecondsLeft(snapshot, now) > 0;
}
