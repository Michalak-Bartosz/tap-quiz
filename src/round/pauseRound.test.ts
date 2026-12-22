import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type RoomSnapshot } from '../domain';
import { canPause, pauseRound, resumeRound, secondsLeft } from './pauseRound';
import { autoEndCloseAt, deadlineCloseAt } from './roundClock';
import { getAnswerSubmissionRejection } from '../game/scoring';

const running = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'QUESTION_ACTIVE', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [], teams: [], teamMode: false, roundAnswers: 0,
  startTime: 1000, answerWindowStartTime: 1000, endsAt: 21_000, audioClipActive: false, clipPending: false,
  answers: { t1: { selectedOption: 1, timestamp: 4000, answeredDuringAudioClip: false } }, ...extra,
});

describe('pauseRound', () => {
  it('pauses only a running timed question', () => {
    expect(canPause(running())).toBe(true);
    expect(canPause(running({ pausedAt: 5000 }))).toBe(false);
    expect(canPause(running({ clipPending: true }))).toBe(false);
    expect(canPause(running({ audioClipActive: true }))).toBe(false);
    expect(canPause(running({ endsAt: undefined }))).toBe(false);
    expect(canPause({ ...running(), phase: 'ROUND_SUMMARY' })).toBe(false);
  });

  it('freezes the clock, the deadline and the early end while paused', () => {
    const paused = pauseRound(running(), 6000);
    expect(paused.pausedAt).toBe(6000);
    expect(secondsLeft(paused, 60_000)).toBe(15);
    expect(deadlineCloseAt(paused, 0)).toBeNull();
    expect(autoEndCloseAt(paused, 60_000)).toBeNull();
    expect(getAnswerSubmissionRejection({ phase: 'QUESTION_ACTIVE', questionIndex: 0, submittedQuestionIndex: 0, selectedOption: 0, optionCount: 4, now: 7000, endsAt: 21_000, paused: true })).toBe('paused');
  });

  it('resuming moves the clock and the given answers forward by the time lost', () => {
    const resumed = resumeRound(pauseRound(running(), 6000), 16_000);
    expect(resumed).toMatchObject({ startTime: 11_000, answerWindowStartTime: 11_000, endsAt: 31_000 });
    expect(resumed.pausedAt).toBeUndefined();
    expect(resumed.answers!.t1.timestamp).toBe(14_000);
    expect(secondsLeft(resumed, 16_000)).toBe(15);
  });

  it('does nothing to a question that is not paused', () => {
    const open = running();
    expect(resumeRound(open, 9000)).toBe(open);
  });
});
