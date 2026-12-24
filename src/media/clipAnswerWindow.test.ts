import { describe, expect, it } from 'vitest';
import type { Question } from '../domain';
import { answersFromClipStart, practiceLimitSeconds, scoringLimitSeconds } from './clipAnswerWindow';
import { scoreAnswer } from '../game/scoring';

const base = { timeLimit: 20, audioStartSec: 0 } as const;
const clip = (extra: Partial<Question> = {}) => ({ ...base, audioSourceType: 'url' as const, answerFromClipStart: true, ...extra });

describe('answersFromClipStart', () => {
  it('needs both a clip and the flag', () => {
    expect(answersFromClipStart(clip())).toBe(true);
    expect(answersFromClipStart(clip({ answerFromClipStart: undefined }))).toBe(false);
    expect(answersFromClipStart({ ...base, answerFromClipStart: true })).toBe(false);
  });
});

describe('scoringLimitSeconds', () => {
  it('is the time limit for the classic mode', () => {
    expect(scoringLimitSeconds({ question: clip({ answerFromClipStart: undefined }), answerWindowStartTime: 1000, endsAt: 61000, now: 70000 })).toBe(20);
  });
  it('is the real clip length plus the time limit when answering from the start', () => {
    expect(scoringLimitSeconds({ question: clip(), answerWindowStartTime: 1000, endsAt: 1000 + 50_000, now: 99_000 })).toBe(50);
  });
  it('counts the clip as played so far when the round ends during the clip', () => {
    expect(scoringLimitSeconds({ question: clip(), answerWindowStartTime: 1000, now: 11_000 })).toBe(30);
  });
});

describe('speed in name-that-tune mode', () => {
  it('gives a quicker recogniser more points and answers after the clip less', () => {
    const limit = 50; // 30 s clip + 20 s
    const early = scoreAnswer(true, 4000, limit);
    const atClipEnd = scoreAnswer(true, 30_000, limit);
    const last = scoreAnswer(true, 50_000, limit);
    expect(early).toBeGreaterThan(atClipEnd);
    expect(atClipEnd).toBeGreaterThan(last);
    expect(last).toBe(500);
  });
});

describe('practiceLimitSeconds', () => {
  it('adds the known clip length only when answering from the start', () => {
    expect(practiceLimitSeconds(clip({ audioDurationSec: 12 }))).toBe(32);
    expect(practiceLimitSeconds(clip({ audioStartSec: 10, audioEndSec: 25 }))).toBe(35);
    expect(practiceLimitSeconds(clip())).toBe(20);
    expect(practiceLimitSeconds(clip({ answerFromClipStart: undefined, audioDurationSec: 12 }))).toBe(20);
  });
  it('keeps the clock on whole seconds for a clip cut between seconds', () => {
    expect(practiceLimitSeconds(clip({ audioStartSec: 10.4, audioEndSec: 33 }))).toBe(43);
    expect(practiceLimitSeconds(clip({ audioStartSec: 48.3, audioEndSec: 63.3 }))).toBe(35);
    expect(practiceLimitSeconds(clip({ audioDurationSec: 12.5 }))).toBe(33);
  });
});

describe('answer window while the clip plays', () => {
  it('stays open during the clip even past the forecast end, and closes by the end time afterwards', async () => {
    const { getAnswerSubmissionRejection } = await import('../game/scoring');
    const input = { phase: 'QUESTION_ACTIVE' as const, questionIndex: 0, submittedQuestionIndex: 0, selectedOption: 0, optionCount: 4, endsAt: 1000 };
    expect(getAnswerSubmissionRejection({ ...input, now: 5000, audioClipActive: true })).toBeNull();
    expect(getAnswerSubmissionRejection({ ...input, now: 5000 })).toBe('answer-window-closed');
    expect(getAnswerSubmissionRejection({ ...input, now: 500 })).toBeNull();
  });
});
