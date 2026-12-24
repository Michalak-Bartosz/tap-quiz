import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type RoomSnapshot } from '../domain';
import { readySecondsLeft } from './getReady';
import { canPause, pauseForRestore, pauseRound, resumeRound, secondsLeft } from './pauseRound';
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

  it('never shows more than the limit while the clock is about to start', () => {
    // The "get ready" countdown hides the last 400 ms, so the question is on screen before its clock runs.
    const opening = running({ startTime: 10_000, answerWindowStartTime: 10_000, endsAt: 30_000, answers: {} });
    expect(secondsLeft(opening, 9_600)).toBe(20);
    expect(secondsLeft(opening, 10_000)).toBe(20);
    expect(secondsLeft(opening, 11_000)).toBe(19);
    // A Host screen that went away during the countdown comes back with the full limit too.
    expect(secondsLeft(pauseForRestore(opening, 8_000), 60_000)).toBe(20);
  });

  it('resuming moves the clock and the given answers forward by the time lost', () => {
    const resumed = resumeRound(pauseRound(running(), 6000), 16_000);
    expect(resumed).toMatchObject({ startTime: 11_000, answerWindowStartTime: 11_000, endsAt: 31_000 });
    expect(resumed.pausedAt).toBeUndefined();
    expect(resumed.answers!.t1.timestamp).toBe(14_000);
    expect(secondsLeft(resumed, 16_000)).toBe(15);
  });

  it('brings a Room left mid-question back paused with the time that was left then', () => {
    const restored = pauseForRestore(running(), 6000);
    expect(secondsLeft(restored, 90_000)).toBe(15);
    expect(secondsLeft(resumeRound(restored, 90_000), 90_000)).toBe(15);
  });

  it('leaves a question alone when nothing is counting down', () => {
    for (const snapshot of [
      { ...running(), phase: 'ROUND_SUMMARY' as const },
      { ...running(), endsAt: undefined, clipPending: true },
    ]) expect(pauseForRestore(snapshot, 6000)).toBe(snapshot);
  });

  it('gives a spoken answer its shown time back without pausing the Host\'s verdict', () => {
    const held = { ...running(), buzz: { attempt: 0, step: 'HELD' as const, holder: 'p1', armedAt: 1000, claimedAt: 5000, answerBy: 9000, blocked: [], attempts: [] } };
    const restored = pauseForRestore(held, 6000, 20_000);
    expect(restored.pausedAt).toBeUndefined();
    expect(restored.buzz?.answerBy).toBe(23_000);
  });

  it('holds an auction and the buzzer, and moves them by the time lost', () => {
    const open = { ...running(), endsAt: undefined, clipPending: true, buzz: { attempt: 0, step: 'ARMED' as const, armedAt: 1000, opensAt: 2000, falseStarts: { p1: 7000 }, blocked: [], attempts: [], bid: { length: 10, endsAt: 8000 } } };
    const resumed = resumeRound(pauseForRestore(open, 6000), 16_000);
    expect(resumed.buzz).toMatchObject({ armedAt: 11_000, opensAt: 12_000, falseStarts: { p1: 17_000 }, bid: { endsAt: 18_000 } });
  });

  it('stands the get-ready countdown still', () => {
    const paused = pauseForRestore({ ...running(), startTime: 9000 }, 6500);
    expect(readySecondsLeft(paused, 90_000)).toBe(3);
  });

  it('does nothing to a question that is not paused', () => {
    const open = running();
    expect(resumeRound(open, 9000)).toBe(open);
  });
});
