import { describe, expect, it } from 'vitest';
import { answerCount, correctAnswerCode, decodeSequence, encodeSequence, isAnswerCorrect, orderingDisplayOrder, playerOptions, questionSchema, validateQuiz, type Question, type RoomSnapshot } from '../domain';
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
