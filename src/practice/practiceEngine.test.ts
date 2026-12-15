import { describe, expect, it } from 'vitest';
import { demoQuiz } from '../domain';
import {
  buildPracticeQuestions,
  evaluatePracticeAnswer,
  shuffleChoiceOptions,
  summarizePractice,
  DEFAULT_PRACTICE_OPTIONS,
  type PracticeResult,
} from './practiceEngine';
import { correctAnswerCode, questionKindOf, type Question } from '../domain';

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const choice: Question = {
  id: 'q', text: 'Pick B', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 20, pointsWeight: 1,
} as Question;

describe('practice engine', () => {
  it('keeps the correct choice after shuffling answers', () => {
    for (let seed = 1; seed < 20; seed += 1) {
      const result = shuffleChoiceOptions(choice, seeded(seed));
      expect(result.options[result.correctOptionIndex]).toBe('B');
      expect([...result.options].sort()).toEqual(['A', 'B', 'C', 'D']);
    }
  });

  it('builds a shuffled round that contains every question exactly once', () => {
    const questions = buildPracticeQuestions(demoQuiz, { ...DEFAULT_PRACTICE_OPTIONS, shuffleQuestions: true, shuffleOptions: true }, seeded(7));
    expect(questions.map((question) => question.id).sort()).toEqual(demoQuiz.questions.map((question) => question.id).sort());
    for (const question of questions) {
      const original = demoQuiz.questions.find((entry) => entry.id === question.id)!;
      if (questionKindOf(question) === 'CHOICE') expect(question.options[question.correctOptionIndex]).toBe(original.options[original.correctOptionIndex]);
    }
  });

  it('scores a fast correct answer above a slow one, and flat when untimed', () => {
    const answer = { code: 1 };
    const fast = evaluatePracticeAnswer(choice, answer, 1000, DEFAULT_PRACTICE_OPTIONS);
    const slow = evaluatePracticeAnswer(choice, answer, 19000, DEFAULT_PRACTICE_OPTIONS);
    expect(fast.correct).toBe(true);
    expect(fast.points).toBeGreaterThan(slow.points);
    expect(fast.speedBonus).toBeGreaterThan(slow.speedBonus);
    const flat = evaluatePracticeAnswer(choice, answer, 19000, { ...DEFAULT_PRACTICE_OPTIONS, timed: false });
    expect(flat.points).toBe(1000);
    expect(flat.speedBonus).toBe(0);
  });

  it('scores a wrong or missing answer as zero and lists it as a mistake', () => {
    const wrong = evaluatePracticeAnswer(choice, { code: 0 }, 1000, DEFAULT_PRACTICE_OPTIONS);
    const missed = evaluatePracticeAnswer(choice, null, 20000, DEFAULT_PRACTICE_OPTIONS);
    expect(wrong.points).toBe(0);
    expect(missed.timedOut).toBe(true);
    const summary = summarizePractice([wrong, missed, evaluatePracticeAnswer(choice, { code: correctAnswerCode(choice) }, 0, DEFAULT_PRACTICE_OPTIONS)] as PracticeResult[], DEFAULT_PRACTICE_OPTIONS);
    expect(summary.correctCount).toBe(1);
    expect(summary.mistakes).toHaveLength(2);
    expect(summary.accuracy).toBe(33);
    expect(summary.score).toBe(1000);
    expect(summary.answeredCount).toBe(2);
    expect(summarizePractice([missed] as PracticeResult[], DEFAULT_PRACTICE_OPTIONS).answeredCount).toBe(0);
  });

  it('plays the demo quiz in its translation', () => {
    const questions = buildPracticeQuestions(demoQuiz, { ...DEFAULT_PRACTICE_OPTIONS, language: 'pl' });
    expect(questions).toHaveLength(demoQuiz.questions.length);
  });
});

describe('practice text answers across languages', () => {
  it('accepts the base-language answers when the quiz is practised in a translation', () => {
    const quiz = {
      id: 'z', title: 'Z', description: '', language: 'en' as const,
      questions: [{
        id: 't1', text: 'Capital of Poland?', kind: 'TEXT' as const, options: [], correctOptionIndex: 0,
        acceptedAnswers: ['Warsaw'], timeLimit: 20, pointsWeight: 1, audioStartSec: 0,
      }],
      translations: { pl: { title: 'Z', description: '', questions: { t1: { text: 'Stolica Polski?', options: [], acceptedAnswers: ['Warszawa'] } } } },
    };
    const [question] = buildPracticeQuestions(quiz, { ...DEFAULT_PRACTICE_OPTIONS, language: 'pl' });
    expect(question.text).toBe('Stolica Polski?');
    expect(evaluatePracticeAnswer(question, { code: 0, text: 'warszawa' }, 1000, DEFAULT_PRACTICE_OPTIONS).correct).toBe(true);
    expect(evaluatePracticeAnswer(question, { code: 0, text: 'Warsaw' }, 1000, DEFAULT_PRACTICE_OPTIONS).correct).toBe(true);
    expect(evaluatePracticeAnswer(question, { code: 0, text: 'Krakow' }, 1000, DEFAULT_PRACTICE_OPTIONS).correct).toBe(false);
  });
});

describe('spoken questions in practice', () => {
  const oral = { ...demoQuiz.questions[0], id: 'o', kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer', pointsWeight: 1,
    parts: [{ id: 't', label: 'Title', value: 'Yesterday', visibility: 'hidden' }] } as unknown as Question;
  it('counts what the Player says about their own answer', () => {
    expect(evaluatePracticeAnswer(oral, { code: 1 }, 2000, DEFAULT_PRACTICE_OPTIONS).correct).toBe(true);
    expect(evaluatePracticeAnswer(oral, { code: 0 }, 2000, DEFAULT_PRACTICE_OPTIONS).correct).toBe(false);
    expect(evaluatePracticeAnswer(oral, null, 2000, DEFAULT_PRACTICE_OPTIONS).timedOut).toBe(true);
  });
});
