import { describe, expect, it } from 'vitest';
import { answerCount, correctAnswerCode, correctAnswerText, deliveryOf, isAnswerCorrect, questionSlotCount, validateQuiz } from '../domain';
import { toPlayerSnapshot } from './roomSnapshots';
import { DEFAULT_DEMO_QUIZ } from '../domain';

const oral = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'o1', kind: 'ORAL', text: 'Name that tune', options: [], correctOptionIndex: 0, timeLimit: 30, pointsWeight: 1,
  delivery: 'buzzer', parts: [{ id: 'title', label: 'Title', value: 'Yesterday', visibility: 'hidden' as const }], ...overrides,
});
const quiz = (...questions: Record<string, unknown>[]) => ({ title: 'T', language: 'en', questions });
const error = (value: unknown) => validateQuiz(value).error;

describe('delivery and spoken-answer questions', () => {
  it('accepts a buzzer question with a spoken answer and defaults to everybody answering', () => {
    const result = validateQuiz(quiz(oral({ buzzer: { answerSec: 10, wrongPenalty: 0.5, afterWrong: 'resume' } }), { id: 'c', text: 'Plain?', options: ['a', 'b'], correctOptionIndex: 0 }));
    expect(result.error).toBeUndefined();
    expect(result.quiz?.questions[0].parts?.[0].visibility).toBe('hidden');
    expect(deliveryOf(result.quiz!.questions[1])).toBe('all');
  });

  it('refuses a spoken answer that everybody answers, stray settings and options', () => {
    expect(error(quiz(oral({ delivery: undefined })))).toBeTruthy();
    expect(error(quiz(oral({ delivery: 'all' })))).toBeTruthy();
    expect(error(quiz(oral({ options: ['a', 'b'] })))).toBeTruthy();
    expect(error(quiz(oral({ correctOptionIndex: 1 })))).toBeTruthy();
    expect(error(quiz(oral({ delivery: 'single', buzzer: { answerSec: 5 } })))).toBeTruthy();
    expect(error(quiz(oral({ single: { pick: 'rotate' } })))).toBeTruthy();
    expect(error(quiz({ id: 'c', text: 'Plain?', options: ['a', 'b'], correctOptionIndex: 0, parts: [{ id: 'x', label: 'X', value: 'y' }] }))).toBeTruthy();
    expect(error(quiz(oral({ parts: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, label: 'L', value: 'v' })) })))).toBeTruthy();
  });

  it('has a single answer code that is never correct by itself', () => {
    const question = validateQuiz(quiz(oral())).quiz!.questions[0];
    expect(answerCount(question)).toBe(1);
    expect(questionSlotCount(question)).toBe(1);
    expect(correctAnswerCode(question)).toBe(0);
    expect(correctAnswerText(question)).toBeNull();
    expect(isAnswerCorrect(question, 0)).toBe(false);
  });

  it('tells Players who answers but not what the parts are', () => {
    const question = validateQuiz(quiz(oral())).quiz!.questions[0];
    const room = {
      phase: 'QUESTION_ACTIVE' as const, quiz: { ...DEFAULT_DEMO_QUIZ, questions: [question] }, questionIndex: 0,
      players: [{ id: 'a', token: 'ta', nickname: 'a', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 }],
      teams: [], teamMode: false, roundAnswers: 0, startTime: 1, endsAt: 99_999,
    };
    const sent = toPlayerSnapshot(room, 'ta');
    expect(sent?.quiz.questions[0]).toMatchObject({ kind: 'ORAL', delivery: 'buzzer' });
    expect(JSON.stringify(sent)).not.toContain('Yesterday');
  });
});
