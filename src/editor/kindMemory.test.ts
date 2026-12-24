import { describe, expect, it } from 'vitest';
import { newQuestion, type Question, type QuestionKind } from '../domain';
import { EMPTY_KIND_MEMORY, switchKind, type KindMemory } from './kindMemory';
import { withDelivery } from './questionOps';

const labels = { trueLabel: 'True', falseLabel: 'False' };
const choice: Question = { ...newQuestion(), text: 'Q?', options: ['a', 'b', 'c'], correctOptionIndex: 2 };

/** Clicks through the types one after another; a function edits the question on the way. */
function walk(start: Question, ...steps: Array<QuestionKind | ((question: Question) => Question)>): Question {
  let question = start;
  let memory: KindMemory = EMPTY_KIND_MEMORY;
  for (const step of steps) {
    if (typeof step === 'function') question = step(question);
    else ({ question, memory } = switchKind(question, step, labels, memory));
  }
  return question;
}

describe('looking at another question type and coming back', () => {
  it.each(['TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL'] as const)('keeps choice answers and the correct one through %s', (kind) => {
    expect(walk(choice, kind, 'CHOICE')).toMatchObject({ options: ['a', 'b', 'c'], correctOptionIndex: 2 });
  });
  it('keeps what belongs to each type', () => {
    const slider = { min: 1, max: 9, step: 2, correct: 5, tolerance: 0 };
    expect(walk(choice, 'SLIDER', (q) => ({ ...q, slider }), 'TEXT', 'SLIDER').slider).toEqual(slider);
    expect(walk(choice, 'TEXT', (q) => ({ ...q, acceptedAnswers: ['x', 'y'] }), 'ORAL', 'TEXT').acceptedAnswers).toEqual(['x', 'y']);
    const parts = [{ id: 'artist', label: 'Artist', value: 'Queen' }];
    expect(walk(choice, 'ORAL', (q) => ({ ...q, parts }), 'CHOICE', 'ORAL').parts).toEqual(parts);
    expect(walk(choice, 'TRUE_FALSE', (q) => ({ ...q, correctOptionIndex: 1 }), 'TEXT', 'TRUE_FALSE').correctOptionIndex).toBe(1);
  });
  it('offers the written answers to ordering too, but never to true or false', () => {
    expect(walk(choice, 'SLIDER', 'ORDERING')).toMatchObject({ options: ['a', 'b', 'c'], correctOptionIndex: 0 });
    expect(walk(choice, 'SLIDER', 'TRUE_FALSE').options).toEqual(['True', 'False']);
  });
  it('gives back who answers after a type that decides it by itself', () => {
    expect(walk(choice, 'ORAL').delivery).toBe('buzzer');
    for (const kind of ['CHOICE', 'SLIDER', 'TEXT'] as const) expect(walk(choice, 'ORAL', kind).delivery).toBeUndefined();
    const buzzer: Question = { ...choice, delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 } };
    expect(walk(buzzer, 'SLIDER').delivery).toBeUndefined();
    expect(walk(buzzer, 'SLIDER', 'ORDERING', 'TEXT')).toMatchObject({ delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 } });
    expect(walk({ ...choice, delivery: 'single' }, 'ORAL', 'SLIDER').delivery).toBe('single');
  });
  it('respects a delivery the author picked in the meantime', () => {
    const buzzer: Question = { ...choice, delivery: 'buzzer' };
    expect(walk(buzzer, 'SLIDER', (q) => withDelivery(q, 'single'), 'CHOICE').delivery).toBe('single');
  });
  it('drops the vanishing tile where there are no tiles', () => {
    const buzzer: Question = { ...choice, delivery: 'buzzer', buzzer: { dropWrongTile: true } };
    expect(walk(buzzer, 'TEXT').buzzer).toEqual({});
  });
});

describe('coming back to a type without tiles', () => {
  it.each(['MULTI', 'TEXT'] as const)('does not bring the vanishing tile to %s', (kind) => {
    const buzzer: Question = { ...choice, delivery: 'buzzer', buzzer: { dropWrongTile: true, wrongPenalty: 0.5 } };
    // The slider takes the buzzer away; the next type that allows it gets it back.
    expect(walk(buzzer, 'SLIDER', kind)).toMatchObject({ delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 } });
    expect(walk(buzzer, 'SLIDER', kind).buzzer).not.toHaveProperty('dropWrongTile');
  });
});
