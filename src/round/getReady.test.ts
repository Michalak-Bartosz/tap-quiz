import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { getAnswerSubmissionRejection } from '../game/scoring';
import { isGettingReady, readyLeadMs, readySecondsLeft, READY_LEAD_MS } from './getReady';
import { canPause } from './pauseRound';

const open = { phase: 'QUESTION_ACTIVE' as const, startTime: 10_000 };

describe('get ready', () => {
  it('is on by default and can be switched off', () => {
    expect(readyLeadMs(DEFAULT_ROOM_OPTIONS)).toBe(READY_LEAD_MS);
    expect(readyLeadMs(undefined)).toBe(READY_LEAD_MS);
    expect(readyLeadMs({ ...DEFAULT_ROOM_OPTIONS, getReady: false })).toBe(0);
  });

  it('counts whole seconds down to the start and then stays at 0', () => {
    expect(readySecondsLeft(open, 7_000)).toBe(3);
    expect(readySecondsLeft(open, 8_001)).toBe(2);
    expect(readySecondsLeft(open, 9_500)).toBe(1);
    expect(readySecondsLeft(open, 9_999)).toBe(0);
    expect(readySecondsLeft(open, 10_000)).toBe(0);
    expect(readySecondsLeft({ phase: 'ROUND_SUMMARY', startTime: 10_000 }, 7_000)).toBe(0);
    expect(isGettingReady(open, 9_000)).toBe(true);
    expect(isGettingReady(open, 10_500)).toBe(false);
  });

  it('refuses answers before the start (with a little tolerance) and cannot be paused', () => {
    const answer = (now: number) => getAnswerSubmissionRejection({ phase: 'QUESTION_ACTIVE', questionIndex: 0, submittedQuestionIndex: 0, selectedOption: 0, optionCount: 4, now, endsAt: 30_000, startTime: 10_000 });
    expect(answer(8_000)).toBe('not-started');
    expect(answer(9_700)).toBeNull();
    expect(canPause({ ...open, endsAt: 30_000, pausedAt: undefined, audioClipActive: false, clipPending: false, buzz: undefined }, 8_000)).toBe(false);
    expect(canPause({ ...open, endsAt: 30_000, pausedAt: undefined, audioClipActive: false, clipPending: false, buzz: undefined }, 10_500)).toBe(true);
  });

  it('shows no countdown for a question without lead, whatever the phone clock offset', () => {
    const now = 50_000;
    const noLead = { phase: 'QUESTION_ACTIVE', startTime: now };
    for (const offset of [-300, -50, 0, 50, 300, 5_000]) {
      expect(readySecondsLeft(noLead, now + offset)).toBe(0);
    }
    expect(readySecondsLeft(noLead, now - 5_000)).toBe(5);
  });

  it('keeps counting with a negative or positive clock offset', () => {
    const open = { phase: 'QUESTION_ACTIVE', startTime: 10_000 };
    expect(readySecondsLeft(open, 7_000 - 250)).toBe(4);
    expect(readySecondsLeft(open, 7_000 + 250)).toBe(3);
    expect(readySecondsLeft(open, 9_500)).toBe(1);
  });
});
