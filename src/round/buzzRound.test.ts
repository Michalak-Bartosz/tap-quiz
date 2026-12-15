import { describe, expect, it } from 'vitest';
import { demoQuiz, type Player, type Question, type RoomSnapshot } from '../domain';
import { claimRefusal, eligibleBuzzers, isAutoJudged, judgeFloor, takeFloor, winningAttempt } from './buzzRound';
import { deadlineCloseAt, autoEndCloseAt } from './roundClock';
import { clipStarted, openQuestion } from './roundTransitions';
import { scoreRound } from './scoreRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

function room(question: Partial<Question> = {}, extra: Partial<RoomSnapshot> = {}): RoomSnapshot {
  const oral = { ...demoQuiz.questions[0], id: 'o', kind: 'ORAL' as const, options: [], correctOptionIndex: 0, delivery: 'buzzer' as const, timeLimit: 20, ...question };
  return {
    phase: 'LOBBY', quiz: { ...demoQuiz, questions: [oral] }, questionIndex: 0,
    players: [player('ann'), player('bob', { score: 500 })], teams: [], teamMode: false, roundAnswers: 0, scoringMode: 'DYNAMIC', ...extra,
  };
}
const open = (question: Partial<Question> = {}, hasClip = false) => openQuestion(room(question), 1000, hasClip);

describe('buzzer round', () => {
  it('opens armed for a buzzer question and without a buzzer otherwise', () => {
    expect(open().buzz).toMatchObject({ attempt: 0, step: 'ARMED', armedAt: 1000, blocked: [], attempts: [] });
    expect(openQuestion(room({ delivery: undefined, kind: undefined, options: ['a', 'b'] }), 1000, false).buzz).toBeUndefined();
  });

  it('lets a Player buzz in only while armed, not shut out, and the window is open', () => {
    const snapshot = open();
    expect(claimRefusal(snapshot, 'ann', 2000)).toBeNull();
    expect(claimRefusal({ ...snapshot, buzz: { ...snapshot.buzz!, blocked: ['ann'] } }, 'ann', 2000)).toBe('blocked');
    expect(claimRefusal(takeFloor(snapshot, 'bob', 1500, 1500), 'ann', 2000)).toBe('not-armed');
    expect(claimRefusal(snapshot, 'ann', 1000 + 20_000 + 5000)).toBe('closed');
    expect(claimRefusal(snapshot, 'ann', 1000 + 20_000 + 100, 300)).toBeNull();
    expect(claimRefusal(room({}, { phase: 'LOBBY' }), 'ann', 2000)).toBe('no-buzzer');
  });

  it('refuses claims before the clip plays and accepts them while it plays', () => {
    const waiting = open({ audioSourceType: 'url', audioUrl: 'https://example.com/a.mp3' }, true);
    expect(claimRefusal(waiting, 'ann', 2000)).toBe('not-playing');
    const playing = clipStarted(waiting, 3000, 8)!;
    expect(playing.buzz?.armedAt).toBe(3000);
    expect(claimRefusal(playing, 'ann', 4000)).toBeNull();
  });

  it('holds the floor and keeps the question from running out under the speaker', () => {
    const held = takeFloor(open(), 'ann', 1500, 1600, 10);
    expect(held.buzz).toMatchObject({ step: 'HELD', holder: 'ann', claimedAt: 1500, answerBy: 11_600, pausedMs: 20_000 + 1000 - 1600 });
    expect(deadlineCloseAt(held, 0)).toBeNull();
    expect(autoEndCloseAt({ ...held, answers: {} }, 2000)).toBeNull();
  });

  it('shuts a Player out after a wrong answer and arms again, keeping the time that was left', () => {
    const held = takeFloor(open(), 'ann', 1500, 1600);
    const again = judgeFloor(held, 'wrong', 5000);
    expect(again.buzz).toMatchObject({ attempt: 1, step: 'ARMED', armedAt: 5000, blocked: ['ann'] });
    expect(again.buzz?.holder).toBeUndefined();
    expect(again.buzz?.attempts).toEqual([{ attempt: 0, playerId: 'ann', claimedAt: 1500, verdict: 'wrong' }]);
    expect(again.endsAt).toBe(5000 + 20_000 + 1000 - 1600);
    expect(eligibleBuzzers(again).map((person) => person.id)).toEqual(['bob']);
    expect(judgeFloor(again, 'wrong', 6000)).toBe(again);
  });

  it('starts a clip over after a wrong answer by default and goes on when the question says so', () => {
    const clip = { audioSourceType: 'url' as const, audioUrl: 'https://example.com/a.mp3' };
    const playing = clipStarted(open(clip, true), 2000, 8)!;
    const restarted = judgeFloor(takeFloor(playing, 'ann', 2500, 2600), 'wrong', 4000);
    expect(restarted).toMatchObject({ clipPending: true, audioClipActive: false });
    expect(restarted.endsAt).toBeUndefined();
    const resumed = judgeFloor(takeFloor(clipStarted(open({ ...clip, buzzer: { afterWrong: 'resume' } }, true), 2000, 8)!, 'ann', 2500, 2600), 'wrong', 4000);
    expect(resumed).toMatchObject({ audioClipActive: true });
    expect(resumed.clipPending).toBeFalsy();
  });

  it('scores the winner a flat share, charges wrong answers and never goes below zero', () => {
    let snapshot = open({ buzzer: { wrongPenalty: 0.5 }, pointsWeight: 2 });
    snapshot = judgeFloor(takeFloor(snapshot, 'bob', 1500, 1500), 'wrong', 3000);
    snapshot = judgeFloor(takeFloor(snapshot, 'ann', 3400, 3500), 'correct', 4000);
    expect(winningAttempt(snapshot.buzz)?.playerId).toBe('ann');
    const { next } = scoreRound(snapshot, 5000);
    const byId = Object.fromEntries(next.players.map((person) => [person.id, person]));
    expect(byId.ann).toMatchObject({ score: 2000, lastCorrect: true, correctAnswers: 1, reactionMs: 3400 - 3000, rank: 1 });
    // bob had 500, loses 1000 but not more than he has
    expect(byId.bob).toMatchObject({ score: 0, lastCorrect: false, roundScore: -500 });
    expect(next.history?.[0].attempts).toHaveLength(2);
    expect(next.history?.[0].results.find((entry) => entry.playerId === 'bob')).toMatchObject({ answered: true, buzzes: 1, correct: false });
  });

  it('gives nobody points when nobody was right', () => {
    const { next } = scoreRound(open(), 25_000);
    expect(next.players.every((person) => person.lastCorrect === false)).toBe(true);
    expect(next.players.map((person) => person.score).sort()).toEqual([0, 500]);
  });
});

describe('auto-judged buzzer questions', () => {
  it('judges choice, true/false and text; leaves spoken answers to the judge', () => {
    const q = (kind: string, delivery = 'buzzer') => ({ id: 'x', text: 'Q?', kind, options: [], correctOptionIndex: 0, timeLimit: 10, pointsWeight: 1, delivery }) as never;
    expect(isAutoJudged(q('CHOICE'))).toBe(true);
    expect(isAutoJudged(q('TRUE_FALSE'))).toBe(true);
    expect(isAutoJudged(q('TEXT'))).toBe(true);
    expect(isAutoJudged(q('ORAL'))).toBe(false);
    expect(isAutoJudged(q('CHOICE', 'all'))).toBe(false);
  });
});
