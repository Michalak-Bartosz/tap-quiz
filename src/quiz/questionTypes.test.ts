import { describe, expect, it } from 'vitest';
import { answerCount, answerCredit, scoreAnswer, correctAnswerCode, decodeSequence, encodeSequence, isAnswerCorrect, orderingDisplayOrder, playerOptions, questionSchema, validateQuiz, type Question, type RoomSnapshot } from '../domain';
import { toPlayerSnapshot } from '../game/roomSnapshots';

const ordering = (overrides: Partial<Question> = {}): Question => questionSchema.parse({
  id: 'o1', text: 'Order the planets', kind: 'ORDERING',
  options: ['Mercury', 'Venus', 'Earth', 'Mars'], correctOptionIndex: 0, ...overrides,
});

describe('sequence codec', () => {
  it('round-trips every permutation of 4 items with unique codes', () => {
    const codes = new Set<number>();
    const perms = (items: number[]): number[][] => items.length <= 1 ? [items]
      : items.flatMap((x, i) => perms([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]));
    for (const p of perms([0, 1, 2, 3])) {
      const code = encodeSequence(p);
      codes.add(code);
      expect(decodeSequence(code, 4)).toEqual(p);
    }
    expect(codes.size).toBe(24);
    expect(Math.max(...codes)).toBe(23);
  });
});

describe('ordering questions', () => {
  it('shuffles deterministically and never presents the correct order', () => {
    for (let n = 2; n <= 4; n += 1) {
      for (let i = 0; i < 50; i += 1) {
        const q = ordering({ id: `q${i}`, options: ['a', 'b', 'c', 'd'].slice(0, n) });
        const order = orderingDisplayOrder(q);
        expect([...order].sort()).toEqual(Array.from({ length: n }, (_, k) => k));
        expect(order).not.toEqual(Array.from({ length: n }, (_, k) => k));
        expect(orderingDisplayOrder(q)).toEqual(order);
      }
    }
  });

  it('accepts exactly the player sequence that restores the authored order', () => {
    const q = ordering();
    const shown = playerOptions(q);
    const pick = ['Mercury', 'Venus', 'Earth', 'Mars'].map((name) => shown.indexOf(name));
    expect(isAnswerCorrect(q, encodeSequence(pick))).toBe(true);
    expect(correctAnswerCode(q)).toBe(encodeSequence(pick));
    expect(isAnswerCorrect(q, encodeSequence([...pick].reverse()))).toBe(false);
    expect(answerCount(q)).toBe(24);
  });

  it('does not leak the authored order to players', () => {
    const quiz = validateQuiz({ title: 't', questions: [ordering()] }).quiz!;
    const snapshot = { phase: 'LOBBY', quiz, questionIndex: 0, teams: [], teamMode: false, roundAnswers: 0,
      players: [{ id: 'p', token: 'k', nickname: 'n', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 }] } as RoomSnapshot;
    const view = toPlayerSnapshot(snapshot, 'k')!;
    expect(view.quiz.questions[0].options).not.toEqual(quiz.questions[0].options);
    expect(view.quiz.questions[0].kind).toBe('ORDERING');
    expect(JSON.stringify(view)).not.toContain('correctOptionIndex');
  });

  it('takes items that read the same in either order', () => {
    const year = ordering({ options: ['1', '9', '9', '1'] });
    const shown = playerOptions(year);
    const all = Array.from({ length: answerCount(year) }, (_, code) => code);
    const reading = all.filter((code) => decodeSequence(code, 4).map((index) => shown[index]).join('') === '1991');
    expect(reading).toHaveLength(4);
    for (const code of all) expect(isAnswerCorrect(year, code)).toBe(reading.includes(code));
    expect(isAnswerCorrect(year, -1)).toBe(false);
    expect(isAnswerCorrect(year, 24)).toBe(false);
  });

  it('validates item counts and correctOptionIndex', () => {
    expect(questionSchema.safeParse({ id: 'x', text: 'abc', kind: 'ORDERING', options: ['a', 'b'], correctOptionIndex: 1 }).success).toBe(false);
    expect(questionSchema.safeParse({ id: 'x', text: 'abc', kind: 'ORDERING', options: ['a', 'b'], correctOptionIndex: 0 }).success).toBe(true);
  });
});

describe('true/false questions', () => {
  it('needs exactly two answers and scores by index', () => {
    const q = questionSchema.parse({ id: 't', text: 'Water is wet', kind: 'TRUE_FALSE', options: ['True', 'False'], correctOptionIndex: 0 });
    expect(isAnswerCorrect(q, 0)).toBe(true);
    expect(isAnswerCorrect(q, 1)).toBe(false);
    expect(questionSchema.safeParse({ ...q, options: ['True', 'False', 'Maybe'] }).success).toBe(false);
  });

  it('survives a JSON export/import round trip', () => {
    const quiz = validateQuiz({ title: 't', questions: [ordering(), { id: 't', text: 'Sky is blue', kind: 'TRUE_FALSE', options: ['True', 'False'], correctOptionIndex: 0 }] }).quiz!;
    const again = validateQuiz(JSON.parse(JSON.stringify(quiz))).quiz!;
    expect(again.questions.map((q) => q.kind)).toEqual(['ORDERING', 'TRUE_FALSE']);
  });
});

describe('closeness points on a slider', () => {
  const slider = { min: 0, max: 10, step: 0.5, correct: 5, tolerance: 0.5, closeRange: 2.5 };
  const near = { id: 'n', text: 'Near?', kind: 'SLIDER' as const, options: [], correctOptionIndex: 0, slider };
  const at = (value: number) => answerCredit(near, value / slider.step);

  it('gives everything inside the tolerance, then falls evenly to nothing at the close range', () => {
    expect([at(5), at(5.5), at(4.5)]).toEqual([1, 1, 1]);
    expect([at(6), at(4), at(6.5), at(7), at(7.5), at(10)]).toEqual([0.75, 0.75, 0.5, 0.25, 0, 0]);
  });

  it('is hit or miss without a close range', () => {
    expect(answerCredit({ ...near, slider: { ...slider, closeRange: undefined } }, 12)).toBe(0);
  });

  it('takes the share of what a hit would earn at the same moment', () => {
    expect(scoreAnswer(0.5, 5000, 20, 'DYNAMIC', 2)).toBe(875);
    expect(scoreAnswer(0.5, 5000, 20, 'FIXED', 2)).toBe(1000);
    expect(scoreAnswer(0, 0, 20)).toBe(0);
  });

  it('wants a close range past the tolerance and on the slider', () => {
    const quiz = (closeRange: number) => validateQuiz({ title: 'Near', description: '', questions: [{ ...near, slider: { ...slider, closeRange }, timeLimit: 10 }] });
    expect(quiz(2.5).error).toBeUndefined();
    expect(quiz(0.5).error).toBeDefined();
    expect(quiz(10.5).error).toBeDefined();
  });
});
