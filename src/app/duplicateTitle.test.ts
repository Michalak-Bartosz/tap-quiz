import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';
import { buildQuizCopy, duplicateTitle } from './library/quizDuplicate';

describe('duplicateTitle', () => {
  it('appends the suffix to a short title', () => {
    expect(duplicateTitle('Quiz', 'copy')).toBe('Quiz (copy)');
  });
  it('keeps the suffix and the 70-character limit for a long title', () => {
    const result = duplicateTitle('x'.repeat(70), 'copy');
    expect([...result]).toHaveLength(70);
    expect(result.endsWith('… (copy)')).toBe(true);
  });
  it('never cuts an emoji in half', () => {
    const result = duplicateTitle('😀'.repeat(70), 'kopia');
    expect(result).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
    expect(result.endsWith(' (kopia)')).toBe(true);
  });
});

describe('buildQuizCopy', () => {
  const { quiz } = validateQuiz({
    id: 'orig', title: 'Quiz', language: 'en',
    questions: [{ id: 'a', text: 'First', options: ['x', 'y'], correctOptionIndex: 0 }, { id: 'b', text: 'Second', options: ['x', 'y'], correctOptionIndex: 1 }],
    translations: { pl: { questions: { a: { text: 'Pierwsze' } } } },
  });
  const copy = buildQuizCopy(quiz!, ((key: string) => key === 'duplicateSuffix' ? 'copy' : key) as never);

  it('gets new ids for the quiz and every question, and a marked title', () => {
    expect(copy.id).not.toBe('orig');
    expect(copy.title).toBe('Quiz (copy)');
    expect(copy.questions.map((question) => question.id)).not.toContain('a');
    expect(new Set(copy.questions.map((question) => question.id)).size).toBe(2);
  });
  it('keeps the rules the quiz suggests, and starts its own dates', () => {
    const made = buildQuizCopy({ ...quiz!, suggestedRules: 'PARTY', createdAt: 1, updatedAt: 2 }, ((key: string) => key) as never);
    expect(made.suggestedRules).toBe('PARTY');
    expect(made.createdAt).toBeUndefined();
    expect(made.updatedAt).toBeUndefined();
  });
  it('leaves the original untouched and moves translations to the new ids', () => {
    expect(quiz!.questions.map((question) => question.id)).toEqual(['a', 'b']);
    const translated = Object.keys(copy.translations?.pl?.questions ?? {});
    expect(translated).toEqual([copy.questions[0].id]);
  });
});
