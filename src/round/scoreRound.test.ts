import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { scoreRound } from './scoreRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

function room(overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  const quiz = { ...DEFAULT_DEMO_QUIZ, questions: DEFAULT_DEMO_QUIZ.questions.map((question) => ({ ...question, kind: 'CHOICE' as const })) };
  return {
    phase: 'QUESTION_ACTIVE', quiz, questionIndex: 0, players: [player('ann'), player('bob'), player('cy')],
    teams: [], teamMode: false, roundAnswers: 0, startTime: 1000, answerWindowStartTime: 1000, endsAt: 21_000,
    scoringMode: 'FIXED', answers: {}, ...overrides,
  };
}

describe('scoreRound', () => {
  it('scores correct answers, ignores wrong and missing ones, and ranks', () => {
    const base = room();
    const question = base.quiz.questions[0];
    const right = question.correctOptionIndex;
    const wrong = (right + 1) % question.options.length;
    const snapshot = room({ answers: {
      't-ann': { selectedOption: right, timestamp: 3000, answeredDuringAudioClip: false },
      't-bob': { selectedOption: wrong, timestamp: 2000, answeredDuringAudioClip: false },
    } });
    const { next, correctOptionIndex } = scoreRound(snapshot, 21_000);
    expect(correctOptionIndex).toBe(right);
    expect(next.phase).toBe('ROUND_SUMMARY');
    expect(next.endsAt).toBeUndefined();
    const byId = Object.fromEntries(next.players.map((person) => [person.id, person]));
    expect(byId.ann).toMatchObject({ score: 1000 * question.pointsWeight, lastCorrect: true, rank: 1, correctAnswers: 1, reactionMs: 2000 });
    expect(byId.bob).toMatchObject({ score: 0, lastCorrect: false, correctAnswers: 0 });
    expect(byId.cy).toMatchObject({ score: 0, lastCorrect: false });
    expect(next.roundAnswers).toBe(2);
    expect(next.history).toHaveLength(1);
    expect(next.history?.[0].results.find((entry) => entry.playerId === 'cy')?.answered).toBe(false);
  });

  it('adds to earlier scores and replaces the record of the same question', () => {
    const base = room();
    const right = base.quiz.questions[0].correctOptionIndex;
    const snapshot = room({
      players: [player('ann', { score: 500 })],
      history: [{ questionIndex: 0, results: [] }],
      answers: { 't-ann': { selectedOption: right, timestamp: 1500, answeredDuringAudioClip: false } },
    });
    const { next } = scoreRound(snapshot, 21_000);
    expect(next.players[0].score).toBe(500 + 1000 * base.quiz.questions[0].pointsWeight);
    expect(next.history).toHaveLength(1);
    expect(next.history?.[0].results).toHaveLength(1);
  });

  it('orders equal scores by the faster average, then nickname, and shares one rank', () => {
    const base = room();
    const right = base.quiz.questions[0].correctOptionIndex;
    const answer = (timestamp: number) => ({ selectedOption: right, timestamp, answeredDuringAudioClip: false });
    const { next } = scoreRound(room({ answers: { 't-ann': answer(5000), 't-bob': answer(2000), 't-cy': answer(2000) } }), 21_000);
    expect(next.players.map((person) => person.id)).toEqual(['bob', 'cy', 'ann']);
    expect(next.players.map((person) => person.rank)).toEqual([1, 1, 1]);
  });

  it('builds the final podium only after the last question, with the team MVP in team rooms', () => {
    const base = room();
    const last = base.quiz.questions.length - 1;
    const right = base.quiz.questions[last].correctOptionIndex;
    const mid = scoreRound(room({ questionIndex: 0 }), 21_000);
    expect(mid.finalPodium).toBeUndefined();
    expect(mid.next.podiumReadyEmitted).toBe(false);
    const teams = [{ id: 'a', name: 'A', color: 'red' }, { id: 'b', name: 'B', color: 'blue' }];
    const snapshot = room({
      questionIndex: last, teamMode: true, teams,
      players: [player('ann', { teamId: 'a' }), player('bob', { teamId: 'b' })],
      answers: { 't-ann': { selectedOption: right, timestamp: 1500, answeredDuringAudioClip: false } },
    });
    const { finalPodium, next } = scoreRound(snapshot, 21_000);
    expect(next.podiumReadyEmitted).toBe(true);
    expect(next.finalPodium).toBe(finalPodium);
    expect(finalPodium?.finalStandings.map((standing) => standing.playerId)).toEqual(['ann', 'bob']);
    expect(finalPodium?.finalStandings[0].totalQuestions).toBe(1);
    expect(finalPodium?.teamStandings?.[0].team.id).toBe('a');
    expect(finalPodium?.mvp).toEqual({ playerId: 'ann', nickname: 'ann' });
  });

  it('scores a team by those who played, over questions asked one Player at a time', () => {
    const teams = [{ id: 'a', name: 'A', color: 'red' }, { id: 'b', name: 'B', color: 'blue' }];
    const right = room().quiz.questions[0].correctOptionIndex;
    const snapshot = room({
      teamMode: true, teams, target: 'ann',
      players: [player('ann', { teamId: 'a' }), player('bob', { teamId: 'a' }), player('cy', { teamId: 'b' })],
      answers: { 't-ann': { selectedOption: right, timestamp: 1500, answeredDuringAudioClip: false } },
    });
    const { next } = scoreRound(snapshot, 21_000);
    const ann = next.players.find((person) => person.id === 'ann')!;
    expect(ann.teamPoints).toBe(ann.score);
    expect(next.players.find((person) => person.id === 'bob')?.teamPoints).toBeUndefined();
  });

  it('does not touch the input snapshot', () => {
    const snapshot = room();
    const copy = JSON.stringify(snapshot);
    scoreRound(snapshot, 21_000);
    expect(JSON.stringify(snapshot)).toBe(copy);
  });

  it('counts streaks of correct answers and remembers the rank from before the question', () => {
    const right = room().quiz.questions[1].correctOptionIndex;
    const snapshot = room({
      questionIndex: 1,
      players: [player('ann', { score: 1000, rank: 1, streak: 2 }), player('bob', { score: 500, rank: 2, streak: 1 }), player('cy', { score: 0, rank: 3 })],
      answers: { 't-bob': { selectedOption: right, timestamp: 2000, answeredDuringAudioClip: false }, 't-cy': { selectedOption: right, timestamp: 2000, answeredDuringAudioClip: false } },
    });
    const byId = Object.fromEntries(scoreRound(snapshot, 21_000).next.players.map((person) => [person.id, person]));
    expect(byId.ann).toMatchObject({ streak: 0, prevRank: 1 });
    expect(byId.bob).toMatchObject({ streak: 2, prevRank: 2, rank: 1 });
    expect(byId.cy).toMatchObject({ streak: 1, prevRank: 3 });
  });

  it('has no previous rank after the first question', () => {
    const { next } = scoreRound(room(), 21_000);
    expect(next.players.every((person) => person.prevRank === undefined)).toBe(true);
  });

  it('pays a share for a near miss on a slider with closeness points, without the wrong-answer penalty', () => {
    const slider = { min: 0, max: 100, step: 1, correct: 50, tolerance: 5, closeRange: 25 };
    const base = room();
    const quiz = { ...base.quiz, questions: [{ ...base.quiz.questions[0], kind: 'SLIDER' as const, options: [], correctOptionIndex: 0, slider, pointsWeight: 1 }] };
    const answer = (selectedOption: number) => ({ selectedOption, timestamp: 2000, answeredDuringAudioClip: false });
    const { next } = scoreRound(room({
      quiz,
      players: [player('ann', { score: 400 }), player('bob', { score: 400, lives: 2 }), player('cy', { score: 400 })],
      options: { ...DEFAULT_ROOM_OPTIONS, wrongPenalty: 0.25, lives: 2 },
      answers: { 't-ann': answer(54), 't-bob': answer(65), 't-cy': answer(80) },
    }), 21_000);
    const byId = Object.fromEntries(next.players.map((person) => [person.id, person]));
    expect(byId.ann).toMatchObject({ roundScore: 1000, lastCorrect: true });
    expect(byId.bob).toMatchObject({ roundScore: 500, score: 900, lastCorrect: false, correctAnswers: 0, lives: 1 });
    expect(byId.cy).toMatchObject({ roundScore: -250, score: 150, lastCorrect: false });
  });
});
