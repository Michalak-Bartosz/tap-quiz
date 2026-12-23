import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';

/** The JSON Schema published in the docs is the contract AI assistants write against: its limits must be the app's. */
const schemaFiles = import.meta.glob('../../docs/en/ai/quiz-schema.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const schema = JSON.parse(Object.values(schemaFiles)[0]) as {
  properties: Record<string, Record<string, unknown>>;
  $defs: { question: { properties: Record<string, Record<string, unknown>> } };
};
const question = schema.$defs.question.properties;

type Json = Record<string, unknown>;
const baseChoice: Json = { id: 'q1', kind: 'CHOICE', text: 'What is it?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1 };
const quizWith = (overrides: Json) => ({ title: 'Quiz', language: 'en', questions: [{ ...baseChoice, ...overrides }] });
const accepts = (value: unknown) => validateQuiz(value).quiz !== undefined;
const text = (length: number) => 'x'.repeat(length);
const limit = (property: Record<string, unknown>, key: string): number => {
  const value = property[key];
  if (typeof value !== 'number') throw new Error(`Schema has no ${key}`);
  return value;
};

describe('docs JSON Schema matches the app', () => {
  it('question text length', () => {
    const { minLength, maxLength } = { minLength: limit(question.text, 'minLength'), maxLength: limit(question.text, 'maxLength') };
    expect(accepts(quizWith({ text: text(minLength) }))).toBe(true);
    expect(accepts(quizWith({ text: text(minLength - 1) }))).toBe(false);
    expect(accepts(quizWith({ text: text(maxLength) }))).toBe(true);
    expect(accepts(quizWith({ text: text(maxLength + 1) }))).toBe(false);
  });

  it('answer length and count', () => {
    const items = question.options.items as Record<string, unknown>;
    const maxItems = limit(question.options, 'maxItems');
    expect(accepts(quizWith({ options: ['a', text(limit(items, 'maxLength'))] }))).toBe(true);
    expect(accepts(quizWith({ options: ['a', text(limit(items, 'maxLength') + 1)] }))).toBe(false);
    expect(accepts(quizWith({ options: Array.from({ length: maxItems }, (_, i) => `o${i}`) }))).toBe(true);
    expect(accepts(quizWith({ options: Array.from({ length: maxItems + 1 }, (_, i) => `o${i}`) }))).toBe(false);
  });

  it('time limit and points weight', () => {
    const min = limit(question.timeLimit, 'minimum');
    const max = limit(question.timeLimit, 'maximum');
    expect(accepts(quizWith({ timeLimit: min }))).toBe(true);
    expect(accepts(quizWith({ timeLimit: min - 1 }))).toBe(false);
    expect(accepts(quizWith({ timeLimit: max }))).toBe(true);
    expect(accepts(quizWith({ timeLimit: max + 1 }))).toBe(false);
    expect(accepts(quizWith({ pointsWeight: 0 }))).toBe(false);
    expect(accepts(quizWith({ pointsWeight: 0.01 }))).toBe(true);
  });

  it('accepted answers for text questions', () => {
    const items = question.acceptedAnswers.items as Record<string, unknown>;
    const text5 = (acceptedAnswers: string[]) => quizWith({ kind: 'TEXT', options: [], acceptedAnswers });
    expect(accepts(text5(['a']))).toBe(true);
    expect(accepts(text5([]))).toBe(false);
    expect(accepts(text5(Array.from({ length: limit(question.acceptedAnswers, 'maxItems') }, (_, i) => `answer ${i}`)))).toBe(true);
    expect(accepts(text5(Array.from({ length: limit(question.acceptedAnswers, 'maxItems') + 1 }, (_, i) => `answer ${i}`)))).toBe(false);
    expect(accepts(text5([text(limit(items, 'maxLength'))]))).toBe(true);
    expect(accepts(text5([text(limit(items, 'maxLength') + 1)]))).toBe(false);
  });

  it('slider rules', () => {
    const slider = (value: Json) => quizWith({ kind: 'SLIDER', options: [], slider: value });
    expect(accepts(slider({ min: 0, max: 100, step: 5, correct: 50, tolerance: 0 }))).toBe(true);
    expect(accepts(slider({ min: 0, max: 100, step: 5, correct: 52 }))).toBe(false);
    expect(accepts(slider({ min: 0, max: 100, step: 0, correct: 50 }))).toBe(false);
    expect(accepts(slider({ min: 0, max: 100, step: 5, correct: 50, tolerance: -1 }))).toBe(false);
    expect(accepts(slider({ min: 0, max: 1000, step: 1, correct: 50 }))).toBe(true);
    expect(accepts(slider({ min: 0, max: 1001, step: 1, correct: 50 }))).toBe(false);
  });

  it('enumerations and kinds', () => {
    for (const kind of question.kind.enum as string[]) {
      const options: Record<string, Json> = {
        CHOICE: {}, MULTI: { correctOptionIndexes: [0, 1] }, TRUE_FALSE: { options: ['True', 'False'] }, ORDERING: {},
        SLIDER: { options: [], slider: { min: 0, max: 10, step: 1, correct: 5 } }, TEXT: { options: [], acceptedAnswers: ['x'] },
        ORAL: { options: [], delivery: 'buzzer', parts: [{ id: 'p1', label: 'Artist', value: 'Queen' }] },
      };
      expect(accepts(quizWith({ kind, ...options[kind] })), kind).toBe(true);
    }
    expect(accepts(quizWith({ kind: 'ORAL', options: [] }))).toBe(false);
    expect(accepts(quizWith({ kind: 'ORAL', options: [], delivery: 'all' }))).toBe(false);
    expect(accepts(quizWith({ kind: 'MATCHING' }))).toBe(false);
    expect(accepts({ ...quizWith({}), language: 'de' })).toBe(false);
    for (const key of ['icon', 'color', 'language'] as const) {
      for (const value of schema.properties[key].enum as string[]) expect(accepts({ ...quizWith({}), [key]: value }), `${key} ${value}`).toBe(true);
    }
  });

  it('the documented top-level properties are the only ones the schema allows', () => {
    expect(Object.keys(schema.properties).sort()).toEqual(['color', 'description', 'icon', 'language', 'questions', 'suggestedRules', 'title', 'translations']);
  });
});

describe('quiz title and description limits', () => {
  // The app does not reject longer values on import (the studio inputs cap them), so the docs limits are a promise
  // to assistants: every quiz within them must be accepted.
  it('accepts the documented maximum lengths', () => {
    const { title, description } = schema.properties;
    expect(accepts({ ...quizWith({}), title: text(limit(title, 'maxLength')), description: text(limit(description, 'maxLength')) })).toBe(true);
  });
});
