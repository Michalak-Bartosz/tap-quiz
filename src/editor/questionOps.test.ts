import { describe, expect, it } from 'vitest';
import { newQuestion } from '../domain';
import { changeQuestionKind, createQuestion, duplicateQuestion, moveInList, removeOption, totalSeconds } from './questionOps';

const labels = { trueLabel: 'True', falseLabel: 'False' };

describe('question operations', () => {
  it('converts kinds and keeps answers where sensible', () => {
    const choice = { ...newQuestion(), options: ['a', 'b', 'c'], correctOptionIndex: 2 };
    const tf = changeQuestionKind(choice, 'TRUE_FALSE', labels);
    expect(tf.options).toEqual(['True', 'False']);
    const ordering = changeQuestionKind(choice, 'ORDERING', labels);
    expect(ordering.options).toEqual(['a', 'b', 'c']);
    expect(changeQuestionKind(tf, 'CHOICE', labels).options).toEqual(['', '']);
    expect(changeQuestionKind(tf, 'ORDERING', labels).options).toHaveLength(3);
  });
  it('creates preset questions', () => {
    expect(createQuestion('TRUE_FALSE', labels).kind).toBe('TRUE_FALSE');
    expect(createQuestion('MEDIA', labels).audioSourceType).toBe('url');
  });
  it('duplicates with a new id', () => {
    const q = newQuestion();
    const copy = duplicateQuestion(q);
    expect(copy.id).not.toBe(q.id);
    expect(copy.options).not.toBe(q.options);
  });
  it('moves items and removes options keeping the correct index', () => {
    expect(moveInList([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveInList([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
    const q = { ...newQuestion(), options: ['a', 'b', 'c'], correctOptionIndex: 2 };
    expect(removeOption(q, 0).correctOptionIndex).toBe(1);
    expect(removeOption(q, 2).correctOptionIndex).toBe(0);
  });
  it('sums time', () => {
    expect(totalSeconds([{ ...newQuestion(), timeLimit: 10 }, { ...newQuestion(), timeLimit: 20 }])).toBe(30);
  });
});

import { editorText } from './editorText';
describe('editor text', () => {
  it('interpolates values in both languages', () => {
    expect(editorText('en')('questionOf', { n: 2, total: 5 })).toBe('Question 2 of 5');
    expect(editorText('pl')('questionOf', { n: 2, total: 5 })).toBe('Pytanie 2 z 5');
  });
});
