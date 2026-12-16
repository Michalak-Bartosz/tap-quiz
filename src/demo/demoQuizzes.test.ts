import { describe, expect, it } from 'vitest';
import { localizedDemoQuizzes } from './demoQuizzes';
import { validateQuiz } from '../domain';

describe('localizedDemoQuizzes', () => {
  it.each(['en', 'pl'] as const)('returns valid demo quizzes for %s', (locale) => {
    for (const quiz of localizedDemoQuizzes(locale)) {
      expect(validateQuiz(quiz).quiz).toBeDefined();
      expect(quiz.questions).toHaveLength(11);
    }
  });
  it('keeps ids and correct answers stable across languages', () => {
    const [enKoala] = localizedDemoQuizzes('en');
    const [plKoala] = localizedDemoQuizzes('pl');
    expect(plKoala.id).toBe(enKoala.id);
    expect(plKoala.questions.map((q) => q.correctOptionIndex)).toEqual(enKoala.questions.map((q) => q.correctOptionIndex));
    expect(plKoala.title).not.toBe(enKoala.title);
  });
});
