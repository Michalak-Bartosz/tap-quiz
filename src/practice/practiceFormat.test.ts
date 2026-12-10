import { describe, expect, it } from 'vitest';
import { encodeSequence, type Question } from '../domain';
import { formatCorrectAnswer, formatPracticeAnswer } from './practiceFormat';

const base = { id: 'q', text: 'Q', timeLimit: 20, pointsWeight: 1 };
const choice = { ...base, options: ['A', 'B', 'C', 'D'], correctOptionIndex: 2 } as Question;
const text = { ...base, kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Warsaw', 'Warszawa'] } as unknown as Question;
const slider = {
  ...base, kind: 'SLIDER', options: [], correctOptionIndex: 0, slider: { min: 10, max: 20, step: 0.5, correct: 15, tolerance: 0 },
} as unknown as Question;
const ordering = { ...base, kind: 'ORDERING', options: ['first', 'second', 'third'], correctOptionIndex: 0 } as unknown as Question;

describe('formatPracticeAnswer', () => {
  it('shows the placeholder for a skipped question', () => {
    expect(formatPracticeAnswer(choice, null, '—')).toBe('—');
  });
  it('shows a chosen option, or the placeholder for an unknown code', () => {
    expect(formatPracticeAnswer(choice, { code: 1 }, '—')).toBe('B');
    expect(formatPracticeAnswer(choice, { code: 9 }, '—')).toBe('—');
  });
  it('shows typed text, or the placeholder when blank', () => {
    expect(formatPracticeAnswer(text, { code: 0, text: 'Kraków' }, '—')).toBe('Kraków');
    expect(formatPracticeAnswer(text, { code: 0, text: '' }, '—')).toBe('—');
  });
  it('turns a slider step into its value', () => {
    expect(formatPracticeAnswer(slider, { code: 4 }, '—')).toBe('12');
  });
  it('writes an ordering as an arrow chain of the displayed options', () => {
    const answer = formatPracticeAnswer(ordering, { code: encodeSequence([2, 0, 1]) }, '—');
    expect(answer.split(' → ')).toHaveLength(3);
    expect(new Set(answer.split(' → '))).toEqual(new Set(['first', 'second', 'third']));
  });
});

describe('formatCorrectAnswer', () => {
  it('uses the first accepted text and the slider value', () => {
    expect(formatCorrectAnswer(text, '—')).toBe('Warsaw');
    expect(formatCorrectAnswer(slider, '—')).toBe('15');
  });
  it('uses the correct option for choices', () => {
    expect(formatCorrectAnswer(choice, '—')).toBe('C');
  });
  it('lists an ordering in the authored order', () => {
    expect(formatCorrectAnswer(ordering, '—')).toBe('first → second → third');
  });
});
