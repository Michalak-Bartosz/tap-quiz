/**
 * The buzzer delivery of one question, as pure snapshot-to-snapshot functions: the floor is taken by the first claim the
 * arbiter settles, the Host judges the answer, a wrong answer shuts that Player out and arms the buzzer again. The Host hook
 * decides when these happen (a claim settled, a button pressed) and sends the results; the rules live here.
 */
import { clipSecondsOf } from '../media/mediaClip';
import { hasLives, isAlive, isGameOver, shareTeamLives, withStartingLives } from './lives';
import { currentDelivery, isAutoJudgedKind } from './rules';
import { spokenHolder } from './spoken';
import { DEFAULT_BUZZ_ANSWER_SEC } from '../quiz/questionTypes';
import { answersFromClipStart } from '../media/clipAnswerWindow';
import { questionKindOf, type BuzzAnswer, type BuzzAttempt, type BuzzState, type Player, type RoomSnapshot } from '../domain';

/** After a wrong answer on a question without a restarting clip, at least this long is left to buzz in again. */
export const MIN_REARM_MS = 5000;

/** Whether the open question is answered on the buzzer (the author's choice, or the Room's rules). */
export function isBuzzerQuestion(snapshot: Parameters<typeof currentDelivery>[0]): boolean {
  return currentDelivery(snapshot) === 'buzzer';
}

/** Buzzer questions the app judges itself: whoever holds the floor taps a tile or types, and the answer decides. Spoken ones go to the judge. */
export function isAutoJudgedIn(snapshot: Parameters<typeof currentDelivery>[0]): boolean {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  return question !== undefined && isBuzzerQuestion(snapshot) && isAutoJudgedKind(questionKindOf(question));
}

/** The first bid has to come in this long after the question opens; later ones after the last bid. */
const BID_OPENING_MS = 6000;
const BID_AFTER_BID_MS = 4000;
/** How long the running window of the auction lasts in all, for the bar that drains over it. */
export const bidWindowMs = (hasBid: boolean): number => (hasBid ? BID_AFTER_BID_MS : BID_OPENING_MS);

/** Whole seconds of the clip, the most a Player can bid; undefined when the question does not take bids. */
export function bidLengthOf(question: Parameters<typeof clipSecondsOf>[0]): number | undefined {
  if (!(question as { buzzer?: { bid?: boolean } }).buzzer?.bid) return undefined;
  const seconds = clipSecondsOf(question);
  return seconds !== undefined && seconds >= 1 ? Math.floor(seconds) : undefined;
}

/** Reading time before the buzzer opens: a beat plus the time it takes to read the question aloud, within sane bounds. */
const READ_BASE_MS = 1200;
const READ_PER_CHAR_MS = 45;
const READ_MAX_MS = 9000;
/** Somebody who buzzes in before the buzzer opens cannot buzz for this long (a false start). */
export const FALSE_START_MS = 2000;
/** Early claims within this long before the buzzer opens still count: a button hit as the question finishes is not a false start. */
const EARLY_TOLERANCE_MS = 150;

/** How long the question stays unbuzzable while it is read; 0 for a question read aloud by the Host or played as a clip. */
export function readingMs(question: { text: string; kind?: string; audioSourceType?: string }): number {
  if (question.kind === 'ORAL' || question.audioSourceType) return 0;
  return Math.min(READ_MAX_MS, READ_BASE_MS + READ_PER_CHAR_MS * question.text.length);
}

/** A buzzer that is armed for its first attempt (with an auction first, for a question that takes bids). `readMs` keeps it shut while the question is read. */
export function armedBuzz(now: number, bidLength?: number, readMs = 0): BuzzState {
  return { attempt: 0, step: 'ARMED', armedAt: readMs > 0 ? now + readMs : now, blocked: [], attempts: [], ...(readMs > 0 ? { opensAt: now + readMs } : {}), ...(bidLength ? { bid: { length: bidLength, endsAt: now + BID_OPENING_MS } } : {}) };
}

type BidRefusal = 'no-auction' | 'closed' | 'not-lower' | 'out-of-range' | 'out';

/** Whether this Player's bid of `seconds` is allowed now: bidding is open, within the clip, lower than the best bid, from a Player who is playing. */
export function bidRefusal(snapshot: RoomSnapshot, playerId: string, seconds: number, now: number): BidRefusal | null {
  const bid = snapshot.buzz?.bid;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !bid) return 'no-auction';
  if (bid.done || snapshot.pausedAt !== undefined || now > bid.endsAt) return 'closed';
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > bid.length) return 'out-of-range';
  if (bid.best && seconds >= bid.best.seconds) return 'not-lower';
  const person = snapshot.players.find((candidate) => candidate.id === playerId);
  if (!person || (hasLives(snapshot) && !isAlive(person))) return 'out';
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

/** Bids are still coming in: the clip waits, silent and covered. */
export function isAuctionOpen(buzz: BuzzState | undefined): boolean {
  return buzz?.bid !== undefined && !buzz.bid.done;
}

/**
 * The best bid's owner is gone before answering: the bid no longer counts. While bidding is open the others get time to
 * bid again; after it, the question is an ordinary buzzer one with the whole clip, from its start.
 */
export function withdrawBid(snapshot: RoomSnapshot, playerId: string, now: number): RoomSnapshot {
  const { buzz } = snapshot;
  if (buzz?.step !== 'ARMED' || buzz.attempt !== 0 || buzz.bid?.best?.playerId !== playerId) return snapshot;
  const { best: _best, ...bid } = buzz.bid;
  if (!bid.done) return { ...snapshot, buzz: { ...buzz, bid: { ...bid, endsAt: now + BID_AFTER_BID_MS } } };
  return { ...snapshot, buzz: { ...buzz, bid }, ...(snapshot.audioClipActive ? { audioClipActive: false, clipPending: true } : {}) };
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

export type ClaimRefusal = 'no-buzzer' | 'not-armed' | 'blocked' | 'not-playing' | 'closed' | 'reading' | 'false-start';

/** Whether this Player may buzz in right now, or why not. `graceMs` is the extra time their own latency earns after the deadline. */
export function claimRefusal(snapshot: RoomSnapshot, playerId: string, now: number, graceMs = 0): ClaimRefusal | null {
  const { buzz } = snapshot;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !buzz || !isBuzzerQuestion(snapshot)) return 'no-buzzer';
  if (snapshot.pausedAt !== undefined) return 'closed';
  if (buzz.step !== 'ARMED') return 'not-armed';
  // While the auction runs nobody buzzes in; afterwards only the winner of it answers, once the clip has played its seconds.
  if (isAuctionOpen(buzz)) return 'not-playing';
  if (bidSecondsToPlay(buzz) !== undefined) return 'not-armed';
  if (buzz.blocked.includes(playerId)) return 'blocked';
  if ((buzz.falseStarts?.[playerId] ?? 0) > now) return 'false-start';
  if (buzz.opensAt !== undefined && now + EARLY_TOLERANCE_MS + Math.max(0, graceMs) < buzz.opensAt) return 'reading';
  // With lives, a Player who is out of them watches.
  if (hasLives(snapshot) && !isAlive(snapshot.players.find((person) => person.id === playerId) ?? { lives: 0 })) return 'blocked';
  // Before the clip runs there is nothing to react to.
  if (snapshot.clipPending) return 'not-playing';
  const open = snapshot.audioClipActive === true || (snapshot.endsAt !== undefined && now <= snapshot.endsAt + Math.max(0, graceMs));
  return open ? null : 'closed';
}

/** Marks a Player who buzzed in while the question was still being read: they cannot buzz for a moment. */
export function markFalseStart(snapshot: RoomSnapshot, playerId: string, now: number): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz) return snapshot;
  return { ...snapshot, buzz: { ...buzz, falseStarts: { ...buzz.falseStarts, [playerId]: now + FALSE_START_MS } } };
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
      // The question's clock stops while somebody has the floor; what is left of it comes back with a wrong answer.
      ...(snapshot.endsAt !== undefined ? { pausedMs: Math.max(0, snapshot.endsAt - now) } : {}),
    },
  };
}

/**
 * When the answer of the Player who has the floor becomes wrong by itself: their time to answer plus `graceMs` for the trip
 * from their phone. Only on answers the app judges from a phone; a spoken one waits for the Host. Null while nothing is running.
 */
export function answerTimeoutAt(snapshot: RoomSnapshot, graceMs = 0): number | null {
  const { buzz } = snapshot;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.pausedAt !== undefined || buzz?.step !== 'HELD' || buzz.answerBy === undefined || !isAutoJudgedIn(snapshot) || spokenHolder(snapshot)) return null;
  return buzz.answerBy + Math.max(0, graceMs);
}

/** After a pause the Player who has the floor starts their time to answer again: meanwhile their phone could not send. */
export function renewAnswerTime(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  if (answerTimeoutAt(snapshot) === null || !snapshot.buzz) return snapshot;
  return { ...snapshot, buzz: { ...snapshot.buzz, answerBy: now + answerTimeMs(snapshot) } };
}

/**
 * The whole of the open question's clock in seconds: what the Host's ring and the phones' bars drain out of. On the buzzer
 * the time to read the question is part of it, and a question answered from the start of its clip counts down through the clip.
 */
export function questionClockSeconds(snapshot: RoomSnapshot): number {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (answersFromClipStart(question) && snapshot.answerWindowStartTime !== undefined && snapshot.endsAt !== undefined) {
    return Math.max(question.timeLimit, Math.round((snapshot.endsAt - snapshot.answerWindowStartTime) / 1000));
  }
  return question.timeLimit + (isBuzzerQuestion(snapshot) ? Math.round(readingMs(question) / 1000) : 0);
}

/** The whole time the open question gives to answer once somebody has the floor: every answer clock drains out of it. */
export function answerTimeMs(snapshot: Pick<RoomSnapshot, 'quiz' | 'questionIndex'>): number {
  return (snapshot.quiz.questions[snapshot.questionIndex]?.buzzer?.answerSec ?? DEFAULT_BUZZ_ANSWER_SEC) * 1000;
}

/** Players who could still buzz in after the current attempt. */
export function eligibleBuzzers(snapshot: Pick<RoomSnapshot, 'players' | 'buzz'>): Player[] {
  const blocked = snapshot.buzz?.blocked ?? [];
  // A Player with a phone and a button can still press while their phone is away.
  return snapshot.players.filter((person) => (person.connected || (!person.noPhone && person.button !== undefined)) && isAlive(person) && !blocked.includes(person.id));
}

/**
 * Whether an open buzzer question has nothing left to decide after a wrong answer: nobody can buzz in any more, or the lives it
 * cost leave one Player (or team) standing. The last one standing has won and must not be made to answer for it.
 */
export function isBuzzRoundDecided(snapshot: Pick<RoomSnapshot, 'players' | 'buzz' | 'options' | 'teamMode'>): boolean {
  if (eligibleBuzzers(snapshot).length === 0) return true;
  if (!hasLives(snapshot)) return false;
  const wrongs = (snapshot.buzz?.attempts ?? []).filter((attempt) => attempt.verdict === 'wrong');
  // Somebody who joined while the question was open is in the game too, though their lives come with the score.
  const roster = withStartingLives(snapshot.players, snapshot.options?.lives ?? 0);
  const after = roster.map((person) =>
    ({ ...person, lives: Math.max(0, (person.lives ?? 0) - wrongs.filter((attempt) => attempt.playerId === person.id).length) }));
  return isGameOver(snapshot.teamMode ? shareTeamLives(roster, after) : after, snapshot.teamMode);
}

/**
 * The Host's verdict on the answer of the Player who holds the floor. Correct: the attempt is logged and the round is ready
 * to be scored. Wrong: the Player is shut out and the buzzer arms again, with the clip starting over (the default) or going on.
 */
export function judgeFloor(snapshot: RoomSnapshot, verdict: 'correct' | 'wrong', now: number, answer?: BuzzAnswer): RoomSnapshot {
  const buzz = snapshot.buzz;
  if (!buzz || buzz.step !== 'HELD' || !buzz.holder) return snapshot;
  const attempt: BuzzAttempt = { attempt: buzz.attempt, playerId: buzz.holder, claimedAt: buzz.claimedAt ?? now, verdict, armedAt: buzz.armedAt, ...(answer ? { answer } : {}) };
  const attempts = [...buzz.attempts, attempt];
  if (verdict === 'correct') return { ...snapshot, buzz: { ...buzz, attempts } };
  return rearmed(snapshot, buzz, now, { blocked: [...buzz.blocked, buzz.holder], attempts });
}

/** The Player who had the floor is gone (kicked or left): the buzzer arms again as after a wrong answer, but nothing is held against anybody. */
export function releaseFloor(snapshot: RoomSnapshot, now: number): RoomSnapshot {
  const buzz = snapshot.buzz;
  return buzz?.step === 'HELD' ? rearmed(snapshot, buzz, now, buzz) : snapshot;
}

/** The next attempt after the floor was given up, with the clip starting over (the default) or going on. */
function rearmed(snapshot: RoomSnapshot, held: BuzzState, now: number, { blocked, attempts }: Pick<BuzzState, 'blocked' | 'attempts'>): RoomSnapshot {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const hasClip = Boolean(question.audioSourceType);
  const restart = hasClip && (question.buzzer?.afterWrong ?? 'restart') === 'restart';
  const { holder: _holder, claimedAt: _claimedAt, answerBy: _answerBy, pausedMs, ...rest } = held;
  const armed: BuzzState = { ...rest, attempt: held.attempt + 1, step: 'ARMED', armedAt: now, blocked, attempts };
  if (restart) {
    // The clip starts over and the Host screen plays it again. A question clock that was already running keeps its time
    // (handed back when the clip ends); one that had not started yet starts in full.
    const kept: BuzzState = pausedMs !== undefined && !snapshot.audioClipActive ? { ...armed, pausedMs } : armed;
    return { ...snapshot, buzz: kept, clipPending: true, audioClipActive: false, answerWindowStartTime: undefined, endsAt: undefined };
  }
  // Without a clip, or when it goes on, the clock runs on from where it stopped.
  const endsAt = !snapshot.audioClipActive ? now + Math.max(pausedMs ?? 0, MIN_REARM_MS)
    : pausedMs !== undefined ? now + pausedMs : snapshot.endsAt;
  return { ...snapshot, buzz: armed, ...(endsAt !== undefined ? { endsAt } : {}) };
}

/** The correct attempt of a finished buzzer round, if there was one. */
export function winningAttempt(buzz: BuzzState | undefined): BuzzAttempt | undefined {
  return buzz?.attempts.find((attempt) => attempt.verdict === 'correct');
}
