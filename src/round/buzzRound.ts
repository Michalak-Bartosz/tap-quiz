/**
 * The buzzer delivery of one question, as pure snapshot-to-snapshot functions: the floor is taken by the first claim the
 * arbiter settles, the Host judges the answer, a wrong answer shuts that Player out and arms the buzzer again. The Host hook
 * decides when these happen (a claim settled, a button pressed) and sends the results; the rules live here.
 */
import { clipSecondsOf } from '../mediaClip';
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

/** The first bid has to come in this long after the question opens; later ones after the last bid. */
export const BID_OPENING_MS = 6000;
export const BID_AFTER_BID_MS = 4000;

/** Whole seconds of the clip, the most a Player can bid; undefined when the question does not take bids. */
export function bidLengthOf(question: Parameters<typeof clipSecondsOf>[0]): number | undefined {
  if (!(question as { buzzer?: { bid?: boolean } }).buzzer?.bid) return undefined;
  const seconds = clipSecondsOf(question);
  return seconds !== undefined && seconds >= 1 ? Math.floor(seconds) : undefined;
}

/** A buzzer that is armed for its first attempt (with an auction first, for a question that takes bids). */
export function armedBuzz(now: number, bidLength?: number): BuzzState {
  return { attempt: 0, step: 'ARMED', armedAt: now, blocked: [], attempts: [], ...(bidLength ? { bid: { length: bidLength, endsAt: now + BID_OPENING_MS } } : {}) };
}

export type BidRefusal = 'no-auction' | 'closed' | 'not-lower' | 'out-of-range' | 'out';

/** Whether this Player's bid of `seconds` is allowed now: bidding is open, within the clip, lower than the best bid, from a Player who is playing. */
export function bidRefusal(snapshot: RoomSnapshot, playerId: string, seconds: number, now: number): BidRefusal | null {
  const bid = snapshot.buzz?.bid;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !bid) return 'no-auction';
  if (bid.done || now > bid.endsAt) return 'closed';
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > bid.length) return 'out-of-range';
  if (bid.best && seconds >= bid.best.seconds) return 'not-lower';
  const person = snapshot.players.find((candidate) => candidate.id === playerId);
  if (!person || (isOneOfTen(snapshot) && !isAlive(person))) return 'out';
  return null;
}

/** Takes the bid: it becomes the best, and the auction runs on a few seconds longer unless nobody can go lower. */
export function placeBid(snapshot: RoomSnapshot, playerId: string, seconds: number, now: number): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz?.bid) return snapshot;
  return { ...snapshot, buzz: { ...buzz, bid: { ...buzz.bid, best: { playerId, seconds }, endsAt: seconds <= 1 ? now : now + BID_AFTER_BID_MS } } };
}

/** The auction is over: the best bid (if any) decides how much of the clip is played before that Player answers. */
export function closeBidding(snapshot: RoomSnapshot): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz?.bid || buzz.bid.done) return snapshot;
  return { ...snapshot, buzz: { ...buzz, bid: { ...buzz.bid, done: true } } };
}

/** Seconds of the clip to play for the bid that won, while that bid is the one being answered. */
export function bidSecondsToPlay(buzz: BuzzState | undefined): number | undefined {
  return buzz?.bid?.done && buzz.attempt === 0 ? buzz.bid.best?.seconds : undefined;
}

/** The auction's multiplier on the points: ×2.5 for one second, ×1 for the whole clip. */
export function bidMultiplier(length: number, seconds: number): number {
  if (length <= 1) return 1;
  return 1 + 1.5 * (length - Math.min(length, Math.max(1, seconds))) / (length - 1);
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
  // While the auction runs nobody buzzes in; afterwards only the winner of it answers, once the clip has played its seconds.
  if (buzz.bid && !buzz.bid.done) return 'not-playing';
  if (bidSecondsToPlay(buzz) !== undefined) return 'not-armed';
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
