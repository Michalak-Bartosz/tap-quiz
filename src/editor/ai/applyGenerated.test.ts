import { describe, expect, it } from 'vitest';
import { newQuestion, type Quiz } from '../../domain';
import { changeQuestionKind } from '../questionOps';
import { appendGenerated, isBlankQuiz, promptTarget, replaceWithGenerated } from './applyGenerated';

const question = (id: string, text: string) => ({ ...newQuestion(), id, text, options: ['a', 'b'] });
const quiz = (overrides: Partial<Quiz> = {}): Quiz => ({ id: 'mine', title: 'Mine', description: '', language: 'en', questions: [question('q1', 'First?')], ...overrides });

describe('applyGenerated', () => {
  it('knows a fresh quiz is blank', () => {
    expect(isBlankQuiz(quiz({ title: '', questions: [{ ...newQuestion(), text: '', options: ['', ''] }] }))).toBe(true);
    expect(isBlankQuiz(quiz())).toBe(false);
  });

  it('stays blank whatever type the untouched question is switched to', () => {
    const fresh = { ...newQuestion(), text: '' };
    for (const kind of ['TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL'] as const) {
      const switched = changeQuestionKind(fresh, kind, { trueLabel: 'True', falseLabel: 'False' });
      expect(isBlankQuiz(quiz({ title: '', questions: [switched] })), kind).toBe(true);
    }
  });

  it('is no longer blank once an answer is typed or media attached', () => {
    const fresh = { ...newQuestion(), text: '', options: [] };
    for (const written of [
      { acceptedAnswers: ['Paris'] }, { parts: [{ id: 'p1', label: '', value: 'Queen' }] },
      { imageUrl: 'https://example.com/a.png' }, { youtubeVideoId: 'dQw4w9WgXcQ' }, { uploadedMediaId: 'm1' },
    ]) expect(isBlankQuiz(quiz({ title: '', questions: [{ ...fresh, ...written }] })), JSON.stringify(written)).toBe(false);
  });

  it('replacing keeps only the place of the edited quiz in the library', () => {
    const result = replaceWithGenerated(quiz({ createdAt: 5, updatedAt: 9 }), quiz({ id: 'x', title: 'Generated', questions: [question('q1', 'New?')] }));
    expect(result.id).toBe('mine');
    expect(result.createdAt).toBe(5);
    // The version it was made from: saving compares it with the one in the library.
    expect(result.updatedAt).toBe(9);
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

  it('takes the translated title and description together with the ones it takes from the reply', () => {
    const empty = { title: '', description: '', questions: {} };
    const written = { pl: { title: 'Planety', description: 'O planetach', questions: {} } };
    const reply = quiz({ title: 'Planets', description: 'About planets', questions: [question('q1', 'Only?')], translations: written });
    const untitled = appendGenerated(quiz({ title: '', translations: { pl: empty } }), reply);
    expect(untitled.translations?.pl).toMatchObject({ title: 'Planety', description: 'O planetach' });
    // What the author wrote stays, in the base text and in its translation.
    const titled = appendGenerated(quiz({ title: 'Mine', description: 'Own', translations: { pl: empty } }), reply);
    expect(titled.translations?.pl).toMatchObject({ title: '', description: '' });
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
  it('appends a reply written in a translation of the quiz in the base language of the quiz', () => {
    const edited = quiz({ translations: { pl: { title: 'Mój', description: '', questions: { q1: { text: 'Pierwsze?', options: ['a', 'b'] } } } } });
    const reply = quiz({
      language: 'pl', questions: [question('n1', 'Drugie?')],
      translations: { en: { title: '', description: '', questions: { n1: { text: 'Second?', options: ['c', 'd'] } } } },
    });
    const result = appendGenerated(edited, reply);
    const added = result.questions[1]!;
    expect(added.text).toBe('Second?');
    expect(added.options).toEqual(['c', 'd']);
    expect(result.translations!.pl!.questions[added.id]!.text).toBe('Drugie?');
  });
});
