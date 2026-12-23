/** Questions with several correct answers, from the file to the score. */
import { describe, expect, it } from 'vitest';
import { normalizeAiQuiz } from '../ai/normalizeAiQuiz';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { switchKind, EMPTY_KIND_MEMORY } from '../editor/kindMemory';
import { changeQuestionKind, createQuestion, removeOption } from '../editor/questionOps';
import { describeAnswer } from '../game/gameResults';
import { applyRoomOptionsToQuiz, DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { toPlayerSnapshot } from '../game/roomSnapshots';
import { scoreRound } from '../round/scoreRound';
import { answerCount, answerCredit, correctAnswerCode, decodeChoices, encodeChoices, isAnswerCorrect } from './questionTypes';
import { collectQuizIssues, questionSchema } from './quizSchema';
import { buildQuizStats } from './quizStats';

const labels = { trueLabel: 'True', falseLabel: 'False' };
const question: Question = {
  id: 'm1', kind: 'MULTI', text: 'Which are planets?', options: ['Mars', 'Moon', 'Venus', 'Sun'],
  correctOptionIndex: 0, correctOptionIndexes: [0, 2], timeLimit: 20, pointsWeight: 1, audioStartSec: 0,
};
const quiz = { ...DEFAULT_DEMO_QUIZ, questions: [question], translations: undefined };
const issuesOf = (changed: Partial<Question>) => collectQuizIssues({ title: 'Q', questions: [{ ...question, ...changed }] }).map((issue) => issue.code);

describe('answer codes', () => {
  it('gives every non-empty set of options its own code from 0', () => {
    expect(answerCount(question)).toBe(15);
    const codes = Array.from({ length: 15 }, (_, code) => code);
    expect(codes.map((code) => encodeChoices(decodeChoices(code)))).toEqual(codes);
    expect(decodeChoices(correctAnswerCode(question))).toEqual([0, 2]);
    expect(encodeChoices([])).toBe(-1);
  });

  it('pays a share for part of the set, nothing once a wrong option is in', () => {
    const credit = (picked: number[]) => answerCredit(question, encodeChoices(picked));
    expect(credit([0, 2])).toBe(1);
    expect(credit([2])).toBe(0.5);
    expect(credit([0, 1])).toBe(0);
    expect(credit([0, 1, 2, 3])).toBe(0);
    expect(isAnswerCorrect(question, encodeChoices([0]))).toBe(false);
  });
});

describe('validation and import', () => {
  it('needs at least two different correct answers inside the options', () => {
    expect(issuesOf({})).toEqual([]);
    expect(issuesOf({ correctOptionIndexes: [1] })).toEqual(['multiCorrect']);
    expect(issuesOf({ correctOptionIndexes: [1, 1] })).toEqual(['multiCorrect']);
    expect(issuesOf({ correctOptionIndexes: undefined })).toEqual(['multiCorrect']);
    expect(issuesOf({ options: ['a', 'b'] })).toEqual(['multiCorrect']);
    expect(issuesOf({ correctOptionIndex: 2 })).toEqual(['correctIndexZero']);
    expect(issuesOf({ kind: 'CHOICE' })).toEqual(['strayField']);
  });

  it('reads the ways assistants write several correct answers', () => {
    const read = (raw: Record<string, unknown>) => (normalizeAiQuiz({ questions: [{ text: 'Which?', options: ['a', 'b', 'c'], ...raw }] }) as { questions: Question[] }).questions[0];
    expect(read({ kind: 'multiple select', correctOptionIndexes: ['2', 0, 0] })).toMatchObject({ kind: 'MULTI', correctOptionIndex: 0, correctOptionIndexes: [0, 2] });
    expect(read({ correctOptionIndex: [1, 2] })).toMatchObject({ kind: 'MULTI', correctOptionIndexes: [1, 2] });
    const single = read({ kind: 'MULTI', correctOptionIndices: [1] });
    expect(single).toMatchObject({ kind: 'CHOICE', correctOptionIndex: 1 });
    expect(single.correctOptionIndexes).toBeUndefined();
    expect(questionSchema.safeParse(single).success).toBe(true);
  });
});

describe('editor', () => {
  it('keeps the marked answer when the type changes, and the marks on removal', () => {
    const choice: Question = { ...question, kind: 'CHOICE', correctOptionIndexes: undefined, correctOptionIndex: 2 };
    const multi = changeQuestionKind(choice, 'MULTI', labels);
    expect(multi).toMatchObject({ options: question.options, correctOptionIndex: 0, correctOptionIndexes: [2] });
    const back = changeQuestionKind(question, 'CHOICE', labels);
    expect(back.correctOptionIndex).toBe(0);
    expect(back.correctOptionIndexes).toBeUndefined();
    expect(removeOption(question, 0).correctOptionIndexes).toEqual([1]);
    expect(removeOption(question, 1).correctOptionIndexes).toEqual([0, 1]);
    expect(createQuestion('MULTI', labels)).toMatchObject({ kind: 'MULTI', options: ['', '', ''], correctOptionIndexes: [] });
  });

  it('brings the marks back after a look at another type', () => {
    const away = switchKind(question, 'CHOICE', labels, EMPTY_KIND_MEMORY);
    const back = switchKind(away.question, 'MULTI', labels, away.memory);
    expect(back.question.correctOptionIndexes).toEqual([0, 2]);
    const via = switchKind(question, 'TEXT', labels, EMPTY_KIND_MEMORY);
    expect(switchKind(via.question, 'MULTI', labels, via.memory).question).toMatchObject({ options: question.options, correctOptionIndexes: [0, 2] });
  });
});

describe('a game', () => {
  const player = (id: string): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0 });
  const answer = (picked: number[]) => ({ selectedOption: encodeChoices(picked), timestamp: 2000, answeredDuringAudioClip: false });
  const room: RoomSnapshot = {
    phase: 'QUESTION_ACTIVE', quiz, questionIndex: 0, players: [player('all'), player('half'), player('greedy')], teams: [], teamMode: false,
    roundAnswers: 0, startTime: 1000, answerWindowStartTime: 1000, endsAt: 21_000, scoringMode: 'FIXED',
    answers: { 't-all': answer([0, 2]), 't-half': answer([0]), 't-greedy': answer([0, 1, 2]) },
  };

  it('scores the set, a part of it and a wrong pick', () => {
    const { next } = scoreRound(room, 21_000);
    const byId = Object.fromEntries(next.players.map((person) => [person.id, person]));
    expect(byId.all).toMatchObject({ score: 1000, lastCorrect: true, correctAnswers: 1 });
    expect(byId.half).toMatchObject({ score: 500, lastCorrect: false, correctAnswers: 0 });
    expect(byId.greedy).toMatchObject({ score: 0, lastCorrect: false });
    expect(describeAnswer(question, encodeChoices([0, 2]))).toBe('Mars + Venus');
    const [stats] = buildQuizStats(next).questions;
    expect(stats.distribution.map((bar) => [bar.count, bar.correct])).toEqual([[3, true], [1, false], [2, true], [0, false]]);
  });

  it('keeps the marks on the Host', () => {
    const sent = JSON.stringify(toPlayerSnapshot(room, 't-half'));
    expect(sent).toContain('"kind":"MULTI"');
    expect(sent).not.toContain('correctOptionIndex');
    expect(sent).not.toContain('lastCorrectOption');
  });

  it('keeps the marks on the same texts when answers are shuffled', () => {
    for (const seed of [0, 0.3, 0.6, 0.99]) {
      const [shuffled] = applyRoomOptionsToQuiz(quiz, { ...DEFAULT_ROOM_OPTIONS, shuffleAnswers: true }, () => seed).questions;
      expect(shuffled.correctOptionIndexes?.map((index) => shuffled.options[index]).sort()).toEqual(['Mars', 'Venus']);
      expect(questionSchema.safeParse(shuffled).success).toBe(true);
    }
  });
});
