import { describe, expect, it } from 'vitest';
import { exportFileStem } from './app/useQuizLibrary';
import { collectQuizIssues, demoQuiz, demoQuizTwo, resolvePendingUploads, validateQuiz } from './domain';

describe('exportFileStem', () => {
  it('transliterates Polish letters instead of dropping them', () => {
    expect(exportFileStem('Żółw & Ślimak: Ćwiczenia')).toBe('zolw-slimak-cwiczenia');
  });
  it('falls back to a default for titles without latin letters', () => {
    expect(exportFileStem('日本語')).toBe('tapquiz');
    expect(exportFileStem('   ')).toBe('tapquiz');
  });
});

describe('resolvePendingUploads', () => {
  const question = (id: string, extra = {}) => ({ id, text: `Question ${id}`, options: ['A', 'B'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioStartSec: 0, ...extra });
  it('follows questions by id and drops obsolete entries', () => {
    const quiz = {
      questions: [
        question('b', { audioSourceType: 'upload' as const }),
        question('c', { audioSourceType: 'upload' as const, uploadedMediaId: 'x' }),
        question('d'),
      ],
      pendingMediaUploads: [
        { questionId: 'a', questionIndex: 0, expectedName: 'a.mp3' },
        { questionId: 'b', questionIndex: 1, expectedName: 'b.mp3' },
        { questionId: 'c', questionIndex: 2, expectedName: 'c.mp3' },
        { questionId: 'd', questionIndex: 3, expectedName: 'd.mp3' },
      ],
    };
    expect(resolvePendingUploads(quiz)).toEqual([{ questionId: 'b', questionIndex: 0, expectedName: 'b.mp3' }]);
  });
});

describe('quiz validation', () => {
  it('gives duplicate question ids a fresh id', () => {
    const q = { id: 'same', text: 'Question text', options: ['A', 'B'], correctOptionIndex: 0 };
    const result = validateQuiz({ title: 'Dupes', questions: [q, q, q] });
    const ids = result.quiz?.questions.map((question) => question.id) ?? [];
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe('same');
  });
  it('ships demo quizzes that are valid, offline-safe and cover every question type', () => {
    for (const quiz of [demoQuiz, demoQuizTwo]) {
      expect(collectQuizIssues(quiz)).toEqual([]);
      // Media is embedded as Data URLs: no external links that could die.
      expect(quiz.questions.every((question) => !question.imageUrl || question.imageUrl.startsWith('data:image/'))).toBe(true);
      expect(quiz.questions.every((question) => !question.audioSourceType || question.audioSourceType === 'base64')).toBe(true);
      const categories = quiz.questions.map((question) =>
        question.imageUrl ? 'IMAGE'
          : question.audioUrl?.startsWith('data:video/') ? 'VIDEO'
            : question.audioUrl?.startsWith('data:audio/') ? 'AUDIO'
              : question.kind ?? 'CHOICE');
      expect(categories.sort()).toEqual(['AUDIO', 'CHOICE', 'IMAGE', 'ORDERING', 'SLIDER', 'TEXT', 'TRUE_FALSE', 'VIDEO']);
    }
  });
});
