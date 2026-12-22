import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Quiz, type RoomSnapshot, type RoundRecord } from '../domain';
import { buildResultsExport, resultsToCsv } from '../game/resultsReport';
import { buildQuizStats } from './quizStats';

const quiz: Quiz = { ...DEFAULT_DEMO_QUIZ, questions: DEFAULT_DEMO_QUIZ.questions.slice(0, 4) };
const right = (q: number) => quiz.questions[q].correctOptionIndex;
const wrong = (q: number) => (right(q) + 1) % quiz.questions[q].options.length;

function record(questionIndex: number, picks: Array<number | null>): RoundRecord {
  return {
    questionIndex,
    results: picks.map((pick, i) => pick === null
      ? { playerId: `p${i}`, answered: false, correct: false, points: 0, speedBonus: 0 }
      : { playerId: `p${i}`, answered: true, selectedOption: pick, correct: pick === right(questionIndex), elapsedMs: 2000 + i * 1000, points: 0, speedBonus: 0 }),
  };
}

const snapshot = (history: RoundRecord[]): Pick<RoomSnapshot, 'quiz' | 'history'> => ({ quiz, history });

describe('quiz statistics', () => {
  it('computes rate, timing, top wrong answer and distribution per question', () => {
    const stats = buildQuizStats(snapshot([record(0, [right(0), wrong(0), wrong(0), null])]));
    const [q] = stats.questions;
    expect(q).toMatchObject({ participants: 4, answered: 3, correct: 1, correctRate: 0.25, avgTimeSec: 3 });
    expect(q.topWrong).toEqual({ label: quiz.questions[0].options[wrong(0)], count: 2 });
    expect(q.distribution.reduce((sum, bar) => sum + bar.count, 0)).toBe(4);
    expect(q.distribution.filter((bar) => bar.correct)).toHaveLength(1);
    expect(q.distribution[q.distribution.length - 1]).toMatchObject({ kind: 'none', count: 1 });
  });

  it('ranks hardest and easiest without overlap and summarises the class', () => {
    const stats = buildQuizStats(snapshot([
      record(0, [right(0), right(0)]), record(1, [wrong(1), wrong(1)]), record(2, [right(2), wrong(2)]), record(3, [null, null]),
    ]));
    expect(stats.hardest.map((q) => q.number)).toEqual([2, 4]);
    expect(stats.easiest.map((q) => q.number)).toEqual([1, 3]);
    expect(stats.summary).toMatchObject({ playedQuestions: 4, players: 2, correctRate: 0.375, answerRate: 0.75 });
  });

  it('lists no hardest or easiest question when every question went equally well', () => {
    const stats = buildQuizStats(snapshot([record(0, [wrong(0), null]), record(1, [wrong(1), null]), record(2, [wrong(2), null])]));
    expect(stats.hardest).toEqual([]);
    expect(stats.easiest).toEqual([]);
  });

  it('shows no rankings for a single question and handles empty history', () => {
    expect(buildQuizStats(snapshot([record(0, [right(0)])])).hardest).toEqual([]);
    expect(buildQuizStats(snapshot([])).questions).toEqual([]);
  });

  it('groups short text answers case- and diacritics-insensitively', () => {
    const textQuiz: Quiz = { ...DEFAULT_DEMO_QUIZ, questions: [{ ...DEFAULT_DEMO_QUIZ.questions[0], kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Łódź'] }] };
    const results = ['lodz', 'Łódź', 'Kraków', 'krakow'].map((text, i) => ({
      playerId: `p${i}`, answered: true, selectedOption: 0, text, correct: i < 2, elapsedMs: 1000, points: 0, speedBonus: 0,
    }));
    const [q] = buildQuizStats({ quiz: textQuiz, history: [{ questionIndex: 0, results }] }).questions;
    expect(q.distribution.map((bar) => [bar.count, bar.correct])).toEqual([[2, true], [2, false]]);
    expect(q.topWrong?.count).toBe(2);
  });

  it('is part of the JSON and CSV exports', () => {
    const data = buildResultsExport({ ...snapshot([record(0, [right(0), wrong(0)])]), phase: 'FINAL_PODIUM', questionIndex: 0,
      players: [], teams: [], teamMode: false, roundAnswers: 2 });
    expect(data.statistics.questions[0]).toMatchObject({ number: 1, correctRate: 0.5 });
    expect(resultsToCsv(data, 'en')).toContain('most chosen wrong answer');
    expect(data.playerStatistics.players).toEqual([]);
  });

  it('labels slider ranges with true minus signs so negative ranges stay readable', () => {
    const slider = { ...quiz.questions[0], kind: 'SLIDER' as const, options: [], correctOptionIndex: 0, slider: { min: -10, max: 10, step: 1, correct: -5, tolerance: 0 } };
    const stats = buildQuizStats({
      quiz: { ...quiz, questions: [slider] },
      history: [{ questionIndex: 0, results: [{ playerId: 'p0', answered: true, selectedOption: 5, correct: true, elapsedMs: 1000, points: 0, speedBonus: 0 }] }],
    });
    const labels = stats.questions[0].distribution.map((bar) => bar.label);
    expect(labels[0]).toBe('\u221210 \u2013 \u22126');
    expect(labels.some((label) => label.includes('--'))).toBe(false);
  });

  it('formats fractional slider ranges with the language decimal separator', () => {
    const slider = { ...quiz.questions[0], kind: 'SLIDER' as const, options: [], correctOptionIndex: 0, slider: { min: 0, max: 5, step: 0.5, correct: 2.5, tolerance: 0 } };
    const input = {
      quiz: { ...quiz, questions: [slider] },
      history: [{ questionIndex: 0, results: [{ playerId: 'p0', answered: true, selectedOption: 5, correct: true, elapsedMs: 1000, points: 0, speedBonus: 0 }] }],
    };
    const pl = buildQuizStats(input, 'pl').questions[0];
    expect(pl.distribution.some((bar) => bar.label.includes('2,5'))).toBe(true);
    expect(pl.distribution.some((bar) => bar.label.includes('2.5'))).toBe(false);
    expect(buildQuizStats(input, 'en').questions[0].distribution.some((bar) => bar.label.includes('2.5'))).toBe(true);
  });

  it('reads buzzer answers from the attempts and measures only the Players who took the floor', () => {
    const buzzed = (playerId: string, attempt: number, option: number) =>
      ({ attempt, playerId, claimedAt: 0, verdict: option === right(0) ? 'correct' as const : 'wrong' as const, answer: { option } });
    const results = ['p0', 'p1', 'p2'].map((playerId, i) => ({ playerId, answered: i < 2, correct: i === 1, points: 0, speedBonus: 0 }));
    const [q] = buildQuizStats(snapshot([{ questionIndex: 0, results, attempts: [buzzed('p0', 0, wrong(0)), buzzed('p1', 1, right(0))] }])).questions;
    expect(q).toMatchObject({ participants: 2, answered: 2, correct: 1, correctRate: 0.5, topWrong: { label: quiz.questions[0].options[wrong(0)], count: 1 } });
    expect(q.distribution.map((bar) => bar.count).reduce((sum, count) => sum + count, 0)).toBe(2);
    const silent = buildQuizStats(snapshot([{ questionIndex: 0, results: results.map((entry) => ({ ...entry, answered: false, correct: false })), attempts: [] }])).questions[0];
    expect(silent).toMatchObject({ participants: 3, answered: 0, correctRate: 0 });
  });
});
