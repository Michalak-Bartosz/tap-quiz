import { describe, expect, it } from 'vitest';
import type { Player, RoomSnapshot } from '../domain';
import { AUTO_END_DELAY_MS } from '../game/roomSnapshots';
import { autoEndCloseAt, deadlineCloseAt } from './roundClock';

const player = (id: string, connected = true): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected, correctAnswers: 0, reactionMs: 0 });
const answer = { selectedOption: 0, timestamp: 1, answeredDuringAudioClip: false };

describe('deadlineCloseAt', () => {
  it('is the deadline plus the grace', () => {
    expect(deadlineCloseAt({ phase: 'QUESTION_ACTIVE', endsAt: 10_000 }, 700)).toBe(10_700);
    expect(deadlineCloseAt({ phase: 'QUESTION_ACTIVE', endsAt: 10_000 }, -5)).toBe(10_000);
  });
  it('is none without a deadline, while a clip plays, or when no question is open', () => {
    expect(deadlineCloseAt({ phase: 'QUESTION_ACTIVE' }, 300)).toBeNull();
    expect(deadlineCloseAt({ phase: 'QUESTION_ACTIVE', endsAt: 10_000, audioClipActive: true }, 300)).toBeNull();
    expect(deadlineCloseAt({ phase: 'ROUND_SUMMARY', endsAt: 10_000 }, 300)).toBeNull();
  });
});

describe('autoEndCloseAt', () => {
  const base = (answers: RoomSnapshot['answers'], extra: Partial<RoomSnapshot> = {}) =>
    ({ phase: 'QUESTION_ACTIVE', players: [player('a'), player('b'), player('gone', false)], answers, endsAt: 60_000, ...extra }) as Parameters<typeof autoEndCloseAt>[0];

  it('waits for the pause after the last connected Player answered', () => {
    expect(autoEndCloseAt(base({ 't-a': answer, 't-b': answer }), 1000)).toBe(1000 + AUTO_END_DELAY_MS);
  });
  it('is none while someone connected has not answered', () => {
    expect(autoEndCloseAt(base({ 't-a': answer }), 1000)).toBeNull();
  });
  it('never goes past the deadline', () => {
    expect(autoEndCloseAt(base({ 't-a': answer, 't-b': answer }, { endsAt: 1500 }), 1000)).toBe(1500);
  });
  it('is none while the clip is pending or when the Host turned it off', () => {
    expect(autoEndCloseAt(base({ 't-a': answer, 't-b': answer }, { clipPending: true }), 1000)).toBeNull();
    expect(autoEndCloseAt(base({ 't-a': answer, 't-b': answer }, { options: { autoEndWhenAllAnswered: false } as RoomSnapshot['options'] }), 1000)).toBeNull();
  });
});
