import type { Question } from '../domain';

/**
 * "Name that tune" mode: for a question with a clip the answer clock starts with the clip and answers count while it
 * plays, so the faster a Player recognises it the more points they get. Without the flag the clock starts when the
 * clip ends and answers sent during the clip count as instant (time 0).
 */
export function answersFromClipStart(question: Pick<Question, 'audioSourceType' | 'answerFromClipStart'> | undefined): boolean {
  return Boolean(question?.audioSourceType && question.answerFromClipStart);
}

/**
 * The window a speed bonus is measured against, in seconds. For a question answered from the start of the clip it is
 * the time the clip really played plus the question's time limit; otherwise just the time limit.
 */
export function scoringLimitSeconds(input: {
  question: Pick<Question, 'audioSourceType' | 'answerFromClipStart' | 'timeLimit'>;
  answerWindowStartTime?: number;
  endsAt?: number;
  now: number;
}): number {
  const { question, answerWindowStartTime, endsAt, now } = input;
  if (!answersFromClipStart(question) || answerWindowStartTime === undefined) return question.timeLimit;
  // The round ended while the clip still played (Host pressed the end button): the clip has run until now.
  const windowEnd = endsAt ?? now + question.timeLimit * 1000;
  return Math.max(question.timeLimit, (windowEnd - answerWindowStartTime) / 1000);
}

/** Seconds of a clip with a known end or length; 0 when it plays to the end of the file (length unknown). */
function knownClipSeconds(question: Pick<Question, 'audioSourceType' | 'audioStartSec' | 'audioEndSec' | 'audioDurationSec'>): number {
  if (!question.audioSourceType) return 0;
  if (question.audioDurationSec !== undefined) return question.audioDurationSec;
  return question.audioEndSec !== undefined ? Math.max(0, question.audioEndSec - question.audioStartSec) : 0;
}

/**
 * Practice has no Host to time the clip, so its clock runs from the moment the question opens, clip included. For a
 * question answered from the start of the clip the limit grows by the clip's length, as it does in a room, rounded up
 * to the whole seconds the clock shows (a clip may start and end between seconds).
 */
export function practiceLimitSeconds(question: Pick<Question, 'audioSourceType' | 'answerFromClipStart' | 'timeLimit' | 'audioStartSec' | 'audioEndSec' | 'audioDurationSec'>): number {
  // To the millisecond first: 63.3 - 48.3 is a hair over 15 and must not round up to 16.
  return answersFromClipStart(question) ? question.timeLimit + Math.ceil(Math.round(knownClipSeconds(question) * 1000) / 1000) : question.timeLimit;
}
