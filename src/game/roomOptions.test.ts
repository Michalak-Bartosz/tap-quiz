import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Quiz } from '../domain';
import { applyRoomOptionsToQuiz, containsProfanity, DEFAULT_ROOM_OPTIONS, parseRoomOptions } from './roomOptions';
import { matchingPreset, ROOM_PRESETS } from './rulePresets';

const quiz: Quiz = {
  ...DEFAULT_DEMO_QUIZ,
  questions: [0, 1, 2, 3].map((index) => ({
    id: `q${index}`, text: `Q${index}`, options: ['a', 'b', 'c', 'd'], correctOptionIndex: index, timeLimit: 30, audioStartSec: 0, pointsWeight: 1,
  })),
};
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('applyRoomOptionsToQuiz', () => {
  it('returns the quiz untouched with default options', () => {
    expect(applyRoomOptionsToQuiz(quiz, DEFAULT_ROOM_OPTIONS)).toEqual(quiz);
  });
  it('keeps the correct answer after shuffling answers', () => {
    const result = applyRoomOptionsToQuiz(quiz, { ...DEFAULT_ROOM_OPTIONS, shuffleAnswers: true }, seeded(7));
    result.questions.forEach((question, index) => {
      expect(question.options[question.correctOptionIndex]).toBe(quiz.questions[index].options[quiz.questions[index].correctOptionIndex]);
    });
  });
  it('shuffles questions without losing any', () => {
    const result = applyRoomOptionsToQuiz(quiz, { ...DEFAULT_ROOM_OPTIONS, shuffleQuestions: true }, seeded(3));
    expect(result.questions.map((question) => question.id).sort()).toEqual(['q0', 'q1', 'q2', 'q3']);
  });
  it('applies the time limit override to every question', () => {
    const result = applyRoomOptionsToQuiz(quiz, { ...DEFAULT_ROOM_OPTIONS, timeLimitOverride: 15 });
    expect(result.questions.every((question) => question.timeLimit === 15)).toBe(true);
  });
});

describe('room options', () => {
  it('falls back to defaults for invalid stored data', () => {
    expect(parseRoomOptions({ maxPlayers: 999 })).toEqual(DEFAULT_ROOM_OPTIONS);
    expect(parseRoomOptions(null)).toEqual(DEFAULT_ROOM_OPTIONS);
  });
  it('recognises presets', () => {
    expect(matchingPreset(ROOM_PRESETS.LESSON)).toBe('LESSON');
    expect(matchingPreset(DEFAULT_ROOM_OPTIONS)).toBeNull();
  });
  it('locks the first answer in Party but not in Lesson', () => {
    expect(ROOM_PRESETS.LESSON.lockAnswerAfterFirstChoice).toBe(false);
    expect(ROOM_PRESETS.PARTY.lockAnswerAfterFirstChoice).toBe(true);
    expect(DEFAULT_ROOM_OPTIONS.lockAnswerAfterFirstChoice).toBe(false);
  });
  it('detects offensive nicknames including obfuscation, but not innocent ones', () => {
    expect(containsProfanity('Kurwa123')).toBe(true);
    expect(containsProfanity('f_u_c_k')).toBe(true);
    expect(containsProfanity('Sh1t')).toBe(true);
    expect(containsProfanity('Ola')).toBe(false);
    expect(containsProfanity('Dickens')).toBe(false);
    expect(containsProfanity('Shiitake')).toBe(false);
  });
});
