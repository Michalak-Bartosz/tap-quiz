/**
 * The buzzer delivery of one question, as pure snapshot-to-snapshot functions: the floor is taken by the first claim the
 * arbiter settles, the Host judges the answer, a wrong answer shuts that Player out and arms the buzzer again. The Host hook
 * decides when these happen (a claim settled, a button pressed) and sends the results; the rules live here.
 */
import { inBuzzPhase, isAlive, isOneOfTen } from './oneOfTen';
import { deliveryOf, questionKindOf, type BuzzAnswer, type BuzzAttempt, type BuzzState, type Player, type RoomSnapshot } from '../domain';

/** Seconds a Player who took the floor is shown to have to answer, when the question sets none. */
export const DEFAULT_BUZZ_ANSWER_SEC = 15;
/** After a wrong answer on a question without a restarting clip, at least this long is left to buzz in again. */
export const MIN_REARM_MS = 5000;

export function isBuzzerQuestion(snapshot: Pick<RoomSnapshot, 'quiz' | 'questionIndex' | 'players'> & { options?: { format?: string; buzzerFrom?: number } }): boolean {
  // "1 z 10" asks every question of one Player at a time, whatever the author chose, until the last few fight it out on the buzzer.
  if (snapshot.options?.format === 'oneOfTen') return inBuzzPhase(snapshot);
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  return question !== undefined && deliveryOf(question) === 'buzzer';
}

/** Buzzer questions the app judges itself: whoever holds the floor taps a tile or types, and the answer decides. Spoken ones go to the judge. */
export function isAutoJudged(question: Parameters<typeof questionKindOf>[0] & { delivery?: string }): boolean {
  const kind = questionKindOf(question);
  return deliveryOf(question as never) === 'buzzer' && (kind === 'CHOICE' || kind === 'TRUE_FALSE' || kind === 'TEXT');
}

/** Same, for the open question of a Room: also true for the buzzer phase of "1 z 10". */
export function isAutoJudgedIn(snapshot: Parameters<typeof isBuzzerQuestion>[0]): boolean {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (!question || !isBuzzerQuestion(snapshot)) return false;
  const kind = questionKindOf(question);
  return kind === 'CHOICE' || kind === 'TRUE_FALSE' || kind === 'TEXT';
}

/** A buzzer that is armed for its first attempt. */
export function armedBuzz(now: number): BuzzState {
  return { attempt: 0, step: 'ARMED', armedAt: now, blocked: [], attempts: [] };
}

/** The clip started: the buzzer's reaction clock starts with it. */
export function rearmAt(buzz: BuzzState, now: number): BuzzState {
  return buzz.step === 'ARMED' ? { ...buzz, armedAt: now } : buzz;
}

export type ClaimRefusal = 'no-buzzer' | 'not-armed' | 'blocked' | 'not-playing' | 'closed';

/** Whether this Player may buzz in right now, or why not. `graceMs` is the extra time their own latency earns after the deadline. */
export function claimRefusal(snapshot: RoomSnapshot, playerId: string, now: number, graceMs = 0): ClaimRefusal | null {
  const { buzz } = snapshot;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !buzz || !isBuzzerQuestion(snapshot)) return 'no-buzzer';
  if (buzz.step !== 'ARMED') return 'not-armed';
  if (buzz.blocked.includes(playerId)) return 'blocked';
  // "1 z 10": a Player who is out of lives watches.
  if (isOneOfTen(snapshot) && !isAlive(snapshot.players.find((person) => person.id === playerId) ?? { lives: 0 })) return 'blocked';
  // Before the clip runs there is nothing to react to.
  if (snapshot.clipPending) return 'not-playing';
  const open = snapshot.audioClipActive === true || (snapshot.endsAt !== undefined && now <= snapshot.endsAt + Math.max(0, graceMs));
  return open ? null : 'closed';
}

/** The settled winner takes the floor; the clip is paused by the Host screen while the step is HELD. */
export function takeFloor(snapshot: RoomSnapshot, playerId: string, claimedAt: number, now: number, answerSec?: number): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz || buzz.step !== 'ARMED') return snapshot;
  return {
    ...snapshot,
    buzz: {
      ...buzz,
      step: 'HELD',
      holder: playerId,
      claimedAt,
      answerBy: now + (answerSec ?? DEFAULT_BUZZ_ANSWER_SEC) * 1000,
      ...(snapshot.endsAt !== undefined && !snapshot.audioClipActive ? { pausedMs: Math.max(0, snapshot.endsAt - now) } : {}),
    },
  };
}

/** Players who could still buzz in after the current attempt. */
export function eligibleBuzzers(snapshot: Pick<RoomSnapshot, 'players' | 'buzz'>): Player[] {
  const blocked = snapshot.buzz?.blocked ?? [];
  return snapshot.players.filter((person) => person.connected && isAlive(person) && !blocked.includes(person.id));
}

/**
 * The Host's verdict on the answer of the Player who holds the floor. Correct: the attempt is logged and the round is ready
 * to be scored. Wrong: the Player is shut out and the buzzer arms again, with the clip starting over (the default) or going on.
 */
export function judgeFloor(snapshot: RoomSnapshot, verdict: 'correct' | 'wrong', now: number, answer?: BuzzAnswer): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz || buzz.step !== 'HELD' || !buzz.holder) return snapshot;
  const attempt: BuzzAttempt = { attempt: buzz.attempt, playerId: buzz.holder, claimedAt: buzz.claimedAt ?? now, verdict, ...(answer ? { answer } : {}) };
  const attempts = [...buzz.attempts, attempt];
  if (verdict === 'correct') return { ...snapshot, buzz: { ...buzz, attempts } };
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const hasClip = Boolean(question.audioSourceType);
  const restart = hasClip && (question.buzzer?.afterWrong ?? 'restart') === 'restart';
  const { holder: _holder, claimedAt: _claimedAt, answerBy: _answerBy, pausedMs: _pausedMs, ...rest } = buzz;
  const armed: BuzzState = { ...rest, attempt: buzz.attempt + 1, step: 'ARMED', armedAt: now, blocked: [...buzz.blocked, buzz.holder], attempts };
  if (restart) {
    // The clip starts over: the Host screen plays it again, and the question gets a fresh window when it ends.
    return { ...snapshot, buzz: armed, clipPending: true, audioClipActive: false, answerWindowStartTime: undefined, endsAt: undefined };
  }
  // Without a clip, or when it goes on, the deadline keeps counting from what was left when the floor was taken.
  const endsAt = snapshot.audioClipActive ? snapshot.endsAt : now + Math.max(buzz.pausedMs ?? 0, MIN_REARM_MS);
  return { ...snapshot, buzz: armed, ...(endsAt !== undefined ? { endsAt } : {}) };
}

/** The correct attempt of a finished buzzer round, if there was one. */
export function winningAttempt(buzz: BuzzState | undefined): BuzzAttempt | undefined {
  return buzz?.attempts.find((attempt) => attempt.verdict === 'correct');
}
