import { describe, expect, it } from 'vitest';
import type { Quiz } from '../domain';
import { quizColorFor, quizIconFor } from './quizVisuals';

const quiz = (extra: Partial<Quiz>) => ({ id: 'q', title: 'T', questions: [], ...extra }) as Quiz;

describe('quiz visuals', () => {
  it('uses the chosen icon, then the demo key, then a sparkle', () => {
    expect(quizIconFor(quiz({ icon: 'rocket' as never, demoKey: 'beaver' as never }))).toBe('rocket');
    expect(quizIconFor(quiz({ demoKey: 'beaver' as never }))).toBe('beaver');
    expect(quizIconFor(quiz({}))).toBe('sparkle');
  });
  it('uses the chosen colour, coral for the beaver demo, teal otherwise', () => {
    expect(quizColorFor(quiz({ color: 'violet' as never }))).toBe('violet');
    expect(quizColorFor(quiz({ demoKey: 'beaver' as never }))).toBe('coral');
    expect(quizColorFor(quiz({}))).toBe('teal');
  });
});
