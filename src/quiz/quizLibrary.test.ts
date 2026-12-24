import { describe, expect, it } from 'vitest';
import { exportFileStem } from '../app/library/quizExport';
import { collectQuizIssues, resolvePendingUploads, validateQuiz } from '../domain';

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

  it('gives a repeated id of a judged part its own', () => {
    const parts = [{ id: 'p1', label: 'Artist', value: 'Queen' }, { id: 'p1', label: 'Year', value: '1975' }];
    const result = validateQuiz({ title: 'Parts', questions: [{ text: 'Name it', kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0, parts }] });
    const ids = result.quiz?.questions[0].parts?.map((part) => part.id) ?? [];
    expect(ids[0]).toBe('p1');
    expect(new Set(ids).size).toBe(2);
  });

  it('fills in missing or blank question ids', () => {
    const q = { text: 'Question text', options: ['A', 'B'], correctOptionIndex: 0 };
    const result = validateQuiz({ title: 'No ids', questions: [q, { ...q, id: '  ' }, { ...q, id: 'kept' }] });
    const ids = result.quiz?.questions.map((question) => question.id) ?? [];
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids[2]).toBe('kept');
    expect(collectQuizIssues({ title: 'No ids', questions: [q] })).toEqual([]);
  });

  it('names the type problem when pointsWeight is text', () => {
    const q = { id: 'a', text: 'Question text', options: ['A', 'B'], correctOptionIndex: 0, pointsWeight: '3' };
    expect(collectQuizIssues({ title: 'Text weight', questions: [q] })).toEqual([{ questionIndex: 0, code: 'pointsWeightType' }]);
    const small = collectQuizIssues({ title: 'Small', questions: [{ ...q, pointsWeight: 0 }] });
    expect(small).toEqual([{ questionIndex: 0, code: 'pointsWeight' }]);
  });
});
