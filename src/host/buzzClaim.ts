/**
 * One claim of the buzzer floor, wherever it came from: checked against the Room, then handed to the arbiter, which settles the
 * attempt a moment after its first claim.
 */
import type { RoomSnapshot } from '../domain';
import type { HostRuntime } from '../app/types';
import { addClaim, buttonsInPlay, openBuzzRound, settleAt, BUTTON_COLLECT_WINDOW_MS, BUZZ_COLLECT_WINDOW_MS } from '../game/buzzer';
import { claimRefusal, markFalseStart } from '../round/buzzRound';

export type BuzzClaimContext = {
  runtime: HostRuntime;
  saveSnapshot: (runtime: HostRuntime, next: RoomSnapshot, deferred?: boolean) => void;
  /** Settles the collected claims `delayMs` from now (the Host hook owns the timer). */
  scheduleBuzzSettle: (runtime: HostRuntime, delayMs: number) => void;
};

export function submitBuzzClaim(
  { runtime, saveSnapshot, scheduleBuzzSettle }: BuzzClaimContext,
  { playerId, attempt, receivedAt, travelMs, graceMs }: {
    playerId: string;
    attempt: number;
    /** Host clock when the claim arrived. */
    receivedAt: number;
    /** How long ago the Player is estimated to have pressed. */
    travelMs: number;
    /** The extra time their latency earns after the deadline. */
    graceMs: number;
  },
): void {
  const { snapshot } = runtime;
  if (!snapshot.buzz || attempt !== snapshot.buzz.attempt) return;
  const refusal = claimRefusal(snapshot, playerId, receivedAt, graceMs);
  if (refusal === 'reading') saveSnapshot(runtime, markFalseStart(snapshot, playerId, receivedAt), true);
  if (refusal !== null) return;
  const person = snapshot.players.find((candidate) => candidate.id === playerId);
  if (!person) return;
  const round = runtime.buzzRound?.attempt === snapshot.buzz.attempt && runtime.buzzRound.questionIndex === snapshot.questionIndex
    ? runtime.buzzRound
    : { ...openBuzzRound(snapshot.buzz.attempt, snapshot.buzz.blocked), questionIndex: snapshot.questionIndex };
  const added = addClaim(round, { playerId, attempt, receivedAt, travelMs, score: person.score });
  if ('refused' in added) return;
  runtime.buzzRound = { ...added.round, questionIndex: snapshot.questionIndex };
  const at = settleAt(runtime.buzzRound, buttonsInPlay(snapshot.players) ? BUTTON_COLLECT_WINDOW_MS : BUZZ_COLLECT_WINDOW_MS);
  if (at !== null) scheduleBuzzSettle(runtime, Math.max(0, at - receivedAt));
}
