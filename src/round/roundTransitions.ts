/**
 * How the open question moves through its states, as pure snapshot-to-snapshot functions: the question opens (possibly
 * waiting for its clip), the clip starts, the clip ends. The Host hook only decides *when* these happen and sends the
 * messages; what the Room looks like afterwards is decided here and can be tested without a Host.
 */
import type { BuzzState, RoomSnapshot } from '../domain';
import { answersFromClipStart } from '../media/clipAnswerWindow';
import { pickTarget, isSingleQuestion } from './singleRound';
import { hasLives, isAlive, withStartingLives } from './lives';
import { readyLeadMs } from './getReady';
import { shiftAnswers } from './pauseRound';
import { armedBuzz, bidLengthOf, bidSecondsToPlay, isAuctionOpen, isBuzzerQuestion, MIN_REARM_MS, readingMs, rearmAt, takeFloor } from './buzzRound';

/** The Room with question `snapshot.questionIndex` open for answers. A question with a clip waits for the clip first. */
export function openQuestion(snapshot: RoomSnapshot, now: number, hasAudioClip: boolean): RoomSnapshot {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  // The question's clock starts after the "get ready" countdown; `now` is when the Host opened it.
  const opensAt = now + readyLeadMs(snapshot.options);
  const { buzz: _previous, target: _target, nextTarget, review: _review, ...withoutBuzz } = snapshot;
  const players = hasLives(snapshot) ? withStartingLives(snapshot.players, snapshot.options?.lives ?? 0) : snapshot.players;
  const room = { ...snapshot, players };
  // One Player is asked: the one the last answerer picked, else the next in turn (or as the question's own pick rule says).
  const picked = players.find((person) => person.id === nextTarget && isAlive(person) && person.connected);
  const target = isSingleQuestion(room) ? picked?.id ?? pickTarget(room) : undefined;
  return {
    ...withoutBuzz,
    ...(isBuzzerQuestion(snapshot) ? { buzz: armedBuzz(opensAt, hasAudioClip ? bidLengthOf(question) : undefined, readingMs(question)) } : {}),
    ...(target ? { target } : {}),
    phase: 'QUESTION_ACTIVE',
    startTime: opensAt,
    answerWindowStartTime: hasAudioClip ? undefined : opensAt,
    endsAt: hasAudioClip ? undefined : opensAt + question.timeLimit * 1000 + (isBuzzerQuestion(snapshot) ? readingMs(question) : 0),
    audioClipActive: false,
    clipPending: hasAudioClip,
    answers: {},
    roundAnswers: 0,
    correctOptionIndex: undefined,
    players: players.map((person) => ({
      ...person,
      lastAnswer: undefined,
      lastAnswerText: undefined,
      lastCorrect: undefined,
      roundScore: undefined,
      roundReactionMs: undefined,
    })),
  };
}

/**
 * The clip of the open question has started playing. For a question answered from the start of the clip the answer
 * clock starts now; with a known clip length its countdown runs from here, but that end is only a forecast until the clip
 * really ends (the question never closes while the clip still plays). Null when no clip was pending.
 */
export function clipStarted(snapshot: RoomSnapshot, now: number, clipSeconds?: number): RoomSnapshot | null {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !snapshot.clipPending || isAuctionOpen(snapshot.buzz)) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  // A paused clock is read from the moment of the pause: resuming adds the time since then.
  const at = snapshot.pausedAt ?? now;
  // Time kept from before a restarted clip (see judgeFloor) is all that follows the clip this time.
  const afterClipMs = snapshot.buzz?.pausedMs ?? question.timeLimit * 1000;
  return {
    ...snapshot,
    ...(snapshot.buzz ? { buzz: rearmAt(snapshot.buzz, at) } : {}),
    audioClipActive: true,
    clipPending: false,
    ...(answersFromClipStart(question) ? {
      answerWindowStartTime: at,
      answers: answersFromNewStart(snapshot, at),
      ...(clipSeconds !== undefined && clipSeconds > 0 ? { endsAt: at + clipSeconds * 1000 + afterClipMs } : {}),
    } : {}),
  };
}

/**
 * The answers as the window opens (again) at `start`. A clip cut off by the Host's reload plays again: what was answered
 * during its first run keeps the time it took.
 */
function answersFromNewStart(snapshot: RoomSnapshot, start: number): RoomSnapshot['answers'] {
  const before = snapshot.answerWindowStartTime;
  return before === undefined ? snapshot.answers : shiftAnswers(snapshot.answers, start - before);
}

/**
 * The clip ended (or was skipped): the answer window opens now, or, for a question answered from the start of the clip,
 * keeps the clock that already runs and only gets its real end. Null when no clip was pending or playing.
 */
export function clipEnded(snapshot: RoomSnapshot, now: number): RoomSnapshot | null {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || (!snapshot.clipPending && !snapshot.audioClipActive) || isAuctionOpen(snapshot.buzz)) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const at = snapshot.pausedAt ?? now;
  const answerWindowStartTime = answersFromClipStart(question) && snapshot.audioClipActive &&
    snapshot.answerWindowStartTime !== undefined
    ? snapshot.answerWindowStartTime
    : at;
  const { pausedMs: kept, ...buzz } = snapshot.buzz ?? {};
  // Somebody took the floor before the clip was over (the Host skipped the rest): the whole limit waits for them.
  const held = snapshot.buzz?.step === 'HELD';
  const leftMs = !held && kept !== undefined ? Math.max(kept, MIN_REARM_MS) : question.timeLimit * 1000;
  const ended: RoomSnapshot = {
    ...snapshot,
    ...(snapshot.buzz ? { buzz: { ...(buzz as BuzzState), ...(held ? { pausedMs: leftMs } : {}) } } : {}),
    audioClipActive: false,
    clipPending: false,
    answerWindowStartTime,
    answers: answersFromNewStart(snapshot, answerWindowStartTime),
    endsAt: at + leftMs,
  };
  // The auction's winner heard the seconds they bid and answers now; nobody else can buzz in on this attempt.
  const winner = snapshot.buzz?.step === 'ARMED' && bidSecondsToPlay(snapshot.buzz) !== undefined ? snapshot.buzz.bid?.best?.playerId : undefined;
  return winner ? takeFloor(ended, winner, at, at, question.buzzer?.answerSec) : ended;
}
