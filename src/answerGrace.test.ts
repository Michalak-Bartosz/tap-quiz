import { describe, expect, it } from 'vitest';
import { addRttSample, answerGraceMs, MAX_ANSWER_GRACE_MS, MIN_ANSWER_GRACE_MS, pendingGraceMs } from './answerGrace';
import { getAnswerSubmissionRejection } from './scoring';

describe('answer grace from measured RTT', () => {
  it('uses the minimum without samples and clamps the median to the range', () => {
    expect(answerGraceMs(undefined)).toBe(MIN_ANSWER_GRACE_MS);
    expect(answerGraceMs([40, 60, 50])).toBe(MIN_ANSWER_GRACE_MS);
    expect(answerGraceMs([700, 650, 800])).toBe(700);
    expect(answerGraceMs([9000, 8000, 7000])).toBe(MAX_ANSWER_GRACE_MS);
  });
  it('one slow sample does not move the median', () => {
    expect(answerGraceMs([400, 420, 5000, 410, 430])).toBe(420);
  });
  it('keeps only recent samples and drops impossible ones', () => {
    let samples: number[] = [];
    for (const rtt of [1, 2, 3, 4, 5, 6]) samples = addRttSample(samples, rtt);
    expect(samples).toEqual([2, 3, 4, 5, 6]);
    expect(addRttSample(samples, -5)).toEqual(samples);
    expect(addRttSample(samples, Number.NaN)).toEqual(samples);
    expect(addRttSample(samples, 999_999)).toEqual(samples);
  });
  it('pending grace counts only connected Players who have not answered', () => {
    const runtime = {
      snapshot: {
        players: [
          { id: 'a', token: 'ta', connected: true }, { id: 'b', token: 'tb', connected: true }, { id: 'c', token: 'tc', connected: false },
        ],
        answers: { ta: {} } as Record<string, object>,
      },
      rttSamples: new Map([['a', [1400]], ['b', [500]], ['c', [1400]]]),
    };
    expect(pendingGraceMs(runtime)).toBe(500);
    runtime.snapshot.answers = { ta: {}, tb: {} };
    expect(pendingGraceMs(runtime)).toBe(0);
  });
});

describe('answer window with grace (simulated latency)', () => {
  const base = { phase: 'QUESTION_ACTIVE' as const, questionIndex: 0, submittedQuestionIndex: 0, selectedOption: 0, optionCount: 4, endsAt: 10_000 };
  it('accepts an answer arriving within the grace after the deadline', () => {
    expect(getAnswerSubmissionRejection({ ...base, now: 10_250, graceMs: 300 })).toBeNull();
  });
  it('rejects one arriving after the grace, and without grace after the deadline', () => {
    expect(getAnswerSubmissionRejection({ ...base, now: 10_350, graceMs: 300 })).toBe('answer-window-closed');
    expect(getAnswerSubmissionRejection({ ...base, now: 10_001 })).toBe('answer-window-closed');
  });
});
