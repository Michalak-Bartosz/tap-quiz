import { describe, expect, it } from 'vitest';
import { newQuestion, type Quiz } from '../../domain';
import { appendGenerated, isBlankQuiz, promptTarget, replaceWithGenerated } from './applyGenerated';

const question = (id: string, text: string) => ({ ...newQuestion(), id, text, options: ['a', 'b'] });
const quiz = (overrides: Partial<Quiz> = {}): Quiz => ({ id: 'mine', title: 'Mine', description: '', language: 'en', questions: [question('q1', 'First?')], ...overrides });

describe('applyGenerated', () => {
  it('knows a fresh quiz is blank', () => {
    expect(isBlankQuiz(quiz({ title: '', questions: [{ ...newQuestion(), text: '', options: ['', ''] }] }))).toBe(true);
    expect(isBlankQuiz(quiz())).toBe(false);
  });

  it('replacing keeps only the id of the edited quiz', () => {
    const result = replaceWithGenerated(quiz(), quiz({ id: 'x', title: 'Generated', questions: [question('q1', 'New?')] }));
    expect(result.id).toBe('mine');
    expect(result.title).toBe('Generated');
  });

  it('appends questions with fresh ids after the existing ones', () => {
    const result = appendGenerated(quiz(), quiz({ title: 'Other', questions: [question('q1', 'Second?'), question('q2', 'Third?')] }));
    expect(result.title).toBe('Mine');
    expect(result.questions.map((entry) => entry.text)).toEqual(['First?', 'Second?', 'Third?']);
    expect(new Set(result.questions.map((entry) => entry.id)).size).toBe(3);
  });

  it('drops the blank placeholder question and takes the title of a blank quiz', () => {
    const blank = quiz({ title: '', questions: [{ ...newQuestion(), text: '', options: ['', ''] }] });
    const result = appendGenerated(blank, quiz({ title: 'Generated', questions: [question('q1', 'Only?')] }));
    expect(result.title).toBe('Generated');
    expect(result.questions).toHaveLength(1);
  });

  it('extends the translations the quiz already has, with empty entries where the assistant wrote none', () => {
    const base = quiz({ translations: { pl: { title: 'Moj', description: '', questions: { q1: { text: 'Pierwsze?', options: ['a', 'b'] } } } } });
    const generated = quiz({ questions: [question('q1', 'Second?'), question('q2', 'Third?')],
      translations: { pl: { title: 'x', description: '', questions: { q1: { text: 'Drugie?', options: ['a', 'b'] } } } } });
    const result = appendGenerated(base, generated);
    const entries = result.questions.map((entry) => result.translations?.pl?.questions[entry.id]);
    expect(entries.map((entry) => entry?.text)).toEqual(['Pierwsze?', 'Drugie?', '']);
  });

  it('describes the target for the prompt without blank questions', () => {
    const target = promptTarget(quiz({ questions: [question('q1', 'First?'), { ...newQuestion(), text: '', options: ['', ''] }] }), ['pl']);
    expect(target).toEqual({ title: 'Mine', language: 'en', translations: ['pl'], questions: ['First?'] });
  });
});
