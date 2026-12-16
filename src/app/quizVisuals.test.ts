import { describe, expect, it } from 'vitest';
import type { Quiz } from '../domain';
import { quizColorFor, quizIconFor } from './quizVisuals';

const quiz = (extra: Partial<Quiz>) => ({ id: 'q', title: 'T', questions: [], ...extra }) as Quiz;

describe('quiz visuals', () => {
  it('uses the chosen icon, then a sparkle', () => {
    expect(quizIconFor(quiz({ icon: 'rocket' }))).toBe('rocket');
    expect(quizIconFor(quiz({}))).toBe('sparkle');
  });
  it('uses the chosen colour, then teal', () => {
    expect(quizColorFor(quiz({ color: 'violet' }))).toBe('violet');
    expect(quizColorFor(quiz({}))).toBe('teal');
  });
});
