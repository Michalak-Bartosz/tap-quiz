import { describe, expect, it } from 'vitest';
import { demoQuiz, demoQuizTwo, toQuizPackage, validateQuiz } from './domain';
import { emptyTranslation, hasTranslations, localizeQuiz, pruneTranslations, quizLanguages, resolveQuizLanguage, translationIsComplete, translationProgress } from './translations';

describe('quiz translations', () => {
  it.each([demoQuiz, demoQuizTwo])('demo quiz %# is fully translated into Polish', (quiz) => {
    expect(quizLanguages(quiz)).toEqual(['en', 'pl']);
    expect(translationIsComplete(quiz, 'pl')).toBe(true);
    expect(validateQuiz(quiz).quiz).toBeDefined();
  });

  it('switches language losslessly', () => {
    const pl = localizeQuiz(demoQuiz, 'pl');
    expect(pl.language).toBe('pl');
    expect(pl.title).toBe('Quiz o koalach');
    expect(pl.questions.map((q) => q.correctOptionIndex)).toEqual(demoQuiz.questions.map((q) => q.correctOptionIndex));
    const back = localizeQuiz(pl, 'en');
    expect(back.title).toBe(demoQuiz.title);
    expect(back.questions.map((q) => q.text)).toEqual(demoQuiz.questions.map((q) => q.text));
  });

  it('falls back to the base text for blank translated fields', () => {
    const quiz = { ...demoQuiz, translations: { pl: emptyTranslation(demoQuiz) } };
    expect(localizeQuiz(quiz, 'pl').title).toBe(demoQuiz.title);
    expect(translationProgress(quiz, 'pl').done).toBe(0);
  });

  it('resolves unavailable languages to the base language', () => {
    expect(resolveQuizLanguage({ language: 'en' }, 'pl')).toBe('en');
    expect(resolveQuizLanguage(demoQuiz, 'pl')).toBe('pl');
    expect(hasTranslations({ language: 'en' })).toBe(false);
  });

  it('rejects translations that do not fit the quiz', () => {
    const base = toQuizPackage(demoQuiz);
    const wrongLength = { ...base, translations: { pl: { title: '', description: '', questions: { 'koala-q1': { text: '', options: ['a'] } } } } };
    expect(validateQuiz(wrongLength).error).toMatch(/same number/);
    const sameLanguage = { ...base, translations: { en: { title: 'x', description: '', questions: {} } } };
    expect(validateQuiz(sameLanguage).error).toMatch(/base language/);
  });

  it('prunes translations of removed questions', () => {
    const quiz = { ...demoQuiz, questions: demoQuiz.questions.slice(0, 2) };
    expect(Object.keys(pruneTranslations(quiz).translations!.pl!.questions)).toEqual(['koala-q1', 'koala-q2']);
  });

  it('survives export and import', () => {
    const roundTrip = validateQuiz(JSON.parse(JSON.stringify(toQuizPackage(demoQuiz)))).quiz!;
    expect(roundTrip.translations?.pl?.title).toBe('Quiz o koalach');
  });
});
