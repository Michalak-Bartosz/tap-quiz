import { describe, expect, it } from 'vitest';
import { answerCount, cleanSubmittedText, correctAnswerCode, correctAnswerText, getAnswerSubmissionRejection, isAnswerCorrect, normalizeAnswerText, questionSchema, questionSlotCount, sliderIndexOf, sliderValueAt, validateQuiz, type Question, type RoomSnapshot } from '../domain';
import { toPlayerSnapshot } from './roomSnapshots';

const slider = (overrides: Record<string, unknown> = {}): Question => questionSchema.parse({
  id: 's1', text: 'How tall is Everest in km?', kind: 'SLIDER', options: [], correctOptionIndex: 0,
  slider: { min: 0, max: 20, step: 0.5, correct: 9, tolerance: 1 }, ...overrides,
});
const text = (overrides: Record<string, unknown> = {}): Question => questionSchema.parse({
  id: 't1', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0,
  acceptedAnswers: ['Warsaw', 'Warszawa'], ...overrides,
});

describe('slider questions', () => {
  it('rejects a correct value off the grid, bad ranges and leftover options', () => {
    expect(() => slider({ slider: { min: 0, max: 20, step: 0.5, correct: 8.7, tolerance: 0 } })).toThrow();
    expect(() => slider({ slider: { min: 5, max: 5, step: 1, correct: 5, tolerance: 0 } })).toThrow();
    expect(() => slider({ slider: { min: 0, max: 10, step: 3, correct: 3, tolerance: 0 } })).toThrow();
    expect(() => slider({ slider: { min: 0, max: 100000, step: 1, correct: 3, tolerance: 0 } })).toThrow();
    expect(() => slider({ options: ['a', 'b'] })).toThrow();
    expect(() => slider({ slider: undefined })).toThrow();
  });

  it('keeps tiny steps written in exponent notation instead of rounding them to zero', () => {
    expect(sliderValueAt({ min: 0, max: 0.0001, step: 1e-7 }, 3)).toBe(3e-7);
    expect(sliderValueAt({ min: 1e-7, max: 1e-5, step: 1.5e-7 }, 2)).toBe(4.0e-7);
    expect(sliderValueAt({ min: 0, max: 1, step: 0.1 }, 3)).toBe(0.3);
  });

  it('encodes values as step indexes and scores within the tolerance', () => {
    const q = slider();
    expect(answerCount(q)).toBe(41);
    expect(questionSlotCount(q)).toBe(41);
    expect(sliderValueAt(q.slider!, 17)).toBe(8.5);
    expect(sliderIndexOf(q.slider!, 9)).toBe(18);
    expect(correctAnswerCode(q)).toBe(18);
    expect(isAnswerCorrect(q, 18)).toBe(true);
    expect(isAnswerCorrect(q, 16)).toBe(true); // 8.0 is exactly 1 away from 9
    expect(isAnswerCorrect(q, 15)).toBe(false);
    expect(isAnswerCorrect(slider({ slider: { min: 0, max: 20, step: 1, correct: 9, tolerance: 0 } }), 10)).toBe(false);
    expect(correctAnswerText(q)).toBe('9');
  });

  it('hides the correct value and tolerance from Players but shares the track', () => {
    const quiz = validateQuiz({ title: 'Q', questions: [slider()] }).quiz!;
    const snapshot = {
      phase: 'QUESTION_ACTIVE', quiz: { ...quiz, id: 'q' }, questionIndex: 0, teams: [], teamMode: false,
      players: [{ id: 'p', token: 'tok', nickname: 'Ola', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 }],
      roundAnswers: 0, startTime: 1, endsAt: 99,
    } as RoomSnapshot;
    const view = toPlayerSnapshot(snapshot, 'tok')!;
    expect(view.quiz.questions[0].slider).toEqual({ min: 0, max: 20, step: 0.5 });
    expect(JSON.stringify(view)).not.toContain('"correct"');
    expect(view.currentQuestion?.optionsCount).toBe(41);
  });
});

describe('short text questions', () => {
  it('requires accepted answers and no options', () => {
    expect(() => text({ acceptedAnswers: [] })).toThrow();
    expect(() => text({ acceptedAnswers: undefined })).toThrow();
    expect(() => text({ options: ['a', 'b'] })).toThrow();
    expect(() => questionSchema.parse({ id: 'c', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0, acceptedAnswers: ['x'] })).toThrow();
  });

  it('matches ignoring case, diacritics, punctuation and whitespace', () => {
    expect(normalizeAnswerText('  Zażółć,   GĘŚLĄ jaźń! ')).toBe('zazolc gesla jazn');
    const q = text({ acceptedAnswers: ['Łódź', 'Lodz City'] });
    expect(isAnswerCorrect(q, 0, 'lodz')).toBe(true);
    expect(isAnswerCorrect(q, 0, ' LÓDŹ ')).toBe(true);
    expect(isAnswerCorrect(q, 0, 'lodz  city')).toBe(true);
    expect(isAnswerCorrect(q, 0, 'lodzcity')).toBe(false);
    expect(isAnswerCorrect(q, 0, '')).toBe(false);
    expect(isAnswerCorrect(q, 0)).toBe(false);
    expect(correctAnswerText(q)).toBe('Łódź');
  });

  it('accepts only trimmed, bounded text from the wire', () => {
    expect(cleanSubmittedText('  hi ')).toBe('hi');
    expect(cleanSubmittedText('   ')).toBeNull();
    expect(cleanSubmittedText('x'.repeat(61))).toBeNull();
    expect(cleanSubmittedText(4)).toBeNull();
  });

  it('accepts code 0 only for the single answer slot', () => {
    const q = text();
    const base = { phase: 'QUESTION_ACTIVE' as const, questionIndex: 0, submittedQuestionIndex: 0, now: 1, endsAt: 5, optionCount: answerCount(q) };
    expect(getAnswerSubmissionRejection({ ...base, selectedOption: 0 })).toBeNull();
    expect(getAnswerSubmissionRejection({ ...base, selectedOption: 1 })).toBe('invalid-option');
  });
});

describe('results export of free-form answers', () => {
  it('describes slider values and typed text', async () => {
    const { describeAnswer } = await import('./gameResults');
    expect(describeAnswer(slider(), 17)).toBe('8.5');
    expect(describeAnswer(text(), 0, 'Warszawa')).toBe('Warszawa');
    expect(describeAnswer(text(), undefined)).toBe('');
  });
});

describe('normalizeAnswerText keeps distinguishing symbols', () => {
  it('does not equate negative and positive numbers', () => {
    expect(normalizeAnswerText('-5')).not.toBe(normalizeAnswerText('5'));
    expect(normalizeAnswerText('temperatura -5')).not.toBe(normalizeAnswerText('temperatura 5'));
    expect(normalizeAnswerText('2020-2021')).toBe('2020 2021');
  });
  it('does not equate C#, C++ and C', () => {
    const forms = new Set(['C', 'C#', 'C++'].map(normalizeAnswerText));
    expect(forms.size).toBe(3);
  });
});

describe('normalizeAnswerText ignores punctuation inside words and numbers', () => {
  it.each([['U.S.A.', 'USA'], ["Newton's", 'Newtons'], ['Newton’s', "Newton's"], ['1 000', '1000'], ['1,000', '1000'], ['1 000 000', '1000000']])('%s equals %s', (left, right) => {
    expect(normalizeAnswerText(left)).toBe(normalizeAnswerText(right));
  });
  it.each([['3.5', '35'], ['2020-2021', '20202021'], ['10 20', '1020']])('%s stays different from %s', (left, right) => {
    expect(normalizeAnswerText(left)).not.toBe(normalizeAnswerText(right));
  });
});
