import { describe, expect, it } from 'vitest';
import { newQuestion, questionSchema } from '../domain';
import { changeQuestionKind, createQuestion, defaultCloseRange, duplicateQuestion, moveInList, orderAfterRemoval, relabelTrueFalse, removeOption, totalSeconds, withCopyAfter, touchedIssueCodes, withDelivery } from './questionOps';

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
  it('switches to and from slider and text questions without leaving stale fields', () => {
    const slider = createQuestion('SLIDER', labels);
    expect(slider.kind).toBe('SLIDER');
    expect(slider.options).toEqual([]);
    expect(questionSchema.safeParse({ ...slider, text: 'How many?' }).success).toBe(true);
    const text = changeQuestionKind(slider, 'TEXT', labels);
    expect(text.slider).toBeUndefined();
    expect(text.acceptedAnswers).toEqual(['']);
    expect(questionSchema.safeParse({ ...text, text: 'Say it' }).success).toBe(false);
    const filled = { ...text, text: 'Say it', acceptedAnswers: ['yes'] };
    expect(questionSchema.safeParse(filled).success).toBe(true);
    const choice = changeQuestionKind(filled, 'CHOICE', labels);
    expect(choice.acceptedAnswers).toBeUndefined();
    expect(choice.options).toEqual(['', '']);
    expect(changeQuestionKind(slider, 'TRUE_FALSE', labels).options).toEqual(['True', 'False']);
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

describe('question operations: presets, delivery and edit tracking', () => {
  const choice = { ...newQuestion(), text: 'Q?', options: ['a', 'b', 'c'], correctOptionIndex: 1 };
  it('creates every preset', () => {
    expect(createQuestion('TRUE_FALSE', labels).options).toEqual(['True', 'False']);
    expect(createQuestion('ORDERING', labels).options).toEqual(['', '', '']);
    expect(createQuestion('ORDERING', labels).kind).toBe('ORDERING');
    expect(createQuestion('MEDIA', labels).audioSourceType).toBe('url');
    expect(createQuestion('ORAL', labels).kind).toBe('ORAL');
    expect(createQuestion('IMAGE', labels).kind ?? 'CHOICE').toBe('CHOICE');
  });
  it('gives the media preset a clip that answers from its start, like a clip added later', () => {
    expect(createQuestion('MEDIA', labels).answerFromClipStart).toBe(true);
  });
  it('moves the correct answer with a removed option and never past the end', () => {
    expect(removeOption(choice, 0).correctOptionIndex).toBe(0);
    expect(removeOption(choice, 1).correctOptionIndex).toBe(0);
    expect(removeOption(choice, 2).correctOptionIndex).toBe(1);
    expect(removeOption({ ...choice, options: ['a'], correctOptionIndex: 0 }, 0).options).toEqual([]);
  });
  it('lists the old position of the options that remain', () => {
    expect(orderAfterRemoval(4, 1)).toEqual([0, 2, 3]);
  });
  it('adds up the question times and ignores a broken one', () => {
    expect(totalSeconds([{ ...choice, timeLimit: 20 }, { ...choice, timeLimit: 30 }])).toBe(50);
    expect(totalSeconds([{ ...choice, timeLimit: Number.NaN }, { ...choice, timeLimit: 10 }])).toBe(10);
  });
  it('reports the validation sections only of the part that was edited', () => {
    expect(touchedIssueCodes(choice, choice)).toEqual([]);
    expect(touchedIssueCodes(choice, { ...choice, text: 'Changed?' }).length).toBeGreaterThan(0);
  });
  it('changes who answers and drops the settings of the old delivery', () => {
    const buzzer = withDelivery({ ...choice, buzzer: { penalty: 0.5 } } as never, 'buzzer');
    expect(buzzer).toMatchObject({ delivery: 'buzzer', buzzer: { penalty: 0.5 } });
    const single = withDelivery(buzzer, 'single');
    expect(single).toMatchObject({ delivery: 'single' });
    expect(single).not.toHaveProperty('buzzer');
    const all = withDelivery({ ...single, answerFromClipStart: true } as never, 'all');
    expect(all).not.toHaveProperty('delivery');
    expect(all).toMatchObject({ answerFromClipStart: true });
    expect(withDelivery({ ...choice, answerFromClipStart: true } as never, 'single')).toMatchObject({ answerFromClipStart: true });
    expect(withDelivery({ ...choice, answerFromClipStart: true } as never, 'buzzer')).not.toHaveProperty('answerFromClipStart');
    expect(withDelivery({ ...choice, single: { x: 1 } } as never, 'single')).toMatchObject({ single: { x: 1 } });
  });
  it('does not call a row that was just added a mistake', () => {
    expect(touchedIssueCodes(choice, { ...choice, options: [...choice.options, ''] })).toEqual([]);
    expect(touchedIssueCodes(choice, { ...choice, options: ['a', 'b', ''] })).toContain('answerText');
  });
});

describe('the close range offered for a slider', () => {
  const slider = { min: 0, max: 100, step: 1, correct: 50, tolerance: 0 };

  it('is a quarter of the slider on a step, past the tolerance and never wider than the slider', () => {
    expect(defaultCloseRange(slider)).toBe(25);
    expect(defaultCloseRange({ ...slider, max: 10, step: 0.5, correct: 5 })).toBe(2.5);
    expect(defaultCloseRange({ ...slider, tolerance: 40 })).toBe(41);
    expect(defaultCloseRange({ ...slider, tolerance: 100 })).toBe(100);
    expect(defaultCloseRange({ ...slider, step: 0 })).toBe(25);
  });
});

describe('true/false answers after a change of the base language', () => {
  const trueFalse = (options: string[]) => ({ ...newQuestion(), kind: 'TRUE_FALSE' as const, options, correctOptionIndex: 1 });

  it('are rewritten in the new language', () => {
    const [moved] = relabelTrueFalse([trueFalse(['True', 'False'])], 'en', 'pl');
    expect(moved!.options).toEqual(['Prawda', 'Fałsz']);
    expect(moved!.correctOptionIndex).toBe(1);
  });

  it('are left alone when somebody else wrote them, and so are other types', () => {
    const own = [trueFalse(['Yes', 'No']), { ...newQuestion(), options: ['True', 'False'] }];
    expect(relabelTrueFalse(own, 'en', 'pl')).toEqual(own);
  });
});

describe('a duplicated question', () => {
  it('waits for the same file as its original', () => {
    const source = { ...newQuestion(), id: 'a', audioSourceType: 'upload' as const };
    const quiz = { id: 'q', title: 'T', description: '', language: 'en' as const, questions: [source, { ...newQuestion(), id: 'z' }], pendingMediaUploads: [{ questionId: 'a', questionIndex: 0, expectedName: 'song.mp3' }] };
    const result = withCopyAfter(quiz, 'a', { ...source, id: 'b' });
    expect(result.questions.map((question) => question.id)).toEqual(['a', 'b', 'z']);
    expect(result.pendingMediaUploads!.map((item) => [item.questionId, item.expectedName])).toEqual([['a', 'song.mp3'], ['b', 'song.mp3']]);
  });
});
