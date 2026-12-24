import { describe, expect, it } from 'vitest';
import { translate, type TranslationKey } from '../i18n';
import { encodeSequence, type Question } from '../domain';
import { describePracticeRules, formatCorrectAnswer, formatPracticeAnswer } from './practiceFormat';
import { DEFAULT_PRACTICE_RULES } from './practiceRules';

const base = { id: 'q', text: 'Q', timeLimit: 20, pointsWeight: 1 };
const choice = { ...base, options: ['A', 'B', 'C', 'D'], correctOptionIndex: 2 } as Question;
const text = { ...base, kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Warsaw', 'Warszawa'] } as unknown as Question;
const slider = {
  ...base, kind: 'SLIDER', options: [], correctOptionIndex: 0, slider: { min: 10, max: 20, step: 0.5, correct: 15, tolerance: 0 },
} as unknown as Question;
const ordering = { ...base, kind: 'ORDERING', options: ['first', 'second', 'third'], correctOptionIndex: 0 } as unknown as Question;

describe('formatPracticeAnswer', () => {
  it('shows the placeholder for a skipped question', () => {
    expect(formatPracticeAnswer(choice, null, '—', 'en')).toBe('—');
  });
  it('shows a chosen option, or the placeholder for an unknown code', () => {
    expect(formatPracticeAnswer(choice, { code: 1 }, '—', 'en')).toBe('B');
    expect(formatPracticeAnswer(choice, { code: 9 }, '—', 'en')).toBe('—');
  });
  it('shows typed text, or the placeholder when blank', () => {
    expect(formatPracticeAnswer(text, { code: 0, text: 'Kraków' }, '—', 'en')).toBe('Kraków');
    expect(formatPracticeAnswer(text, { code: 0, text: '' }, '—', 'en')).toBe('—');
  });
  it('turns a slider step into its value', () => {
    expect(formatPracticeAnswer(slider, { code: 4 }, '—', 'en')).toBe('12');
  });
  it('writes an ordering as an arrow chain of the displayed options', () => {
    const answer = formatPracticeAnswer(ordering, { code: encodeSequence([2, 0, 1]) }, '—', 'en');
    expect(answer.split(' → ')).toHaveLength(3);
    expect(new Set(answer.split(' → '))).toEqual(new Set(['first', 'second', 'third']));
  });
});

const t = (key: TranslationKey, values?: Record<string, string | number>) => translate('en', key, values);

describe('formatCorrectAnswer', () => {
  it('uses the first accepted text and the slider value', () => {
    expect(formatCorrectAnswer(text, t, 'en')).toBe('Warsaw');
    expect(formatCorrectAnswer(slider, t, 'en')).toBe('15');
    // A Polish reader gets the decimal comma the editor uses.
    const fraction: Question = { ...slider, slider: { min: 0, max: 5, step: 0.5, correct: 2.5, tolerance: 0 } };
    expect(formatCorrectAnswer(fraction, t, 'pl')).toBe('2,5');
    expect(formatPracticeAnswer(fraction, { code: 3 }, '—', 'pl')).toBe('1,5');
  });
  it('uses the correct option for choices', () => {
    expect(formatCorrectAnswer(choice, t, 'en')).toBe('C');
  });
  it('lists an ordering in the authored order', () => {
    expect(formatCorrectAnswer(ordering, t, 'en')).toBe('first → second → third');
  });
});

describe('describePracticeRules', () => {
  const t = (key: string, values?: Record<string, string | number>) => `${key}${values ? JSON.stringify(values) : ''}`;
  it('is empty when the run plays by the defaults', () => {
    expect(describePracticeRules(DEFAULT_PRACTICE_RULES, t as never)).toBeNull();
  });
  it('lists every rule that differs, in one sentence', () => {
    const rules = { ...DEFAULT_PRACTICE_RULES, timed: true, timeLimitOverride: 15, lives: 2, wrongPenalty: 0.5, targetScore: 5000 };
    expect(describePracticeRules(rules, t as never)).toBe(
      'practiceSumTime{"seconds":15}; practiceSumLives{"count":2}; practiceSumPenalty{"percent":50}; practiceSumTarget{"points":5000}.');
  });
  it('mentions the time limit only while the countdown is on', () => {
    expect(describePracticeRules({ ...DEFAULT_PRACTICE_RULES, timed: false, timeLimitOverride: 15 }, t as never)).toBeNull();
  });
});
