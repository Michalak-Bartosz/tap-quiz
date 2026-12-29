import { describe, expect, it } from 'vitest';
import { correctAnswerCode, DEFAULT_DEMO_QUIZ, DEMO_QUIZZES, isAnswerCorrect, orderingDisplayOrder, toQuizPackage, validateQuiz } from '../domain';
import { toPlayerSnapshot } from '../game/roomSnapshots';
import { reorderOptionTranslations, copyQuestionTranslation, remapTranslationIds, emptyTranslation, hasTranslations, localizeQuiz, pruneTranslations, quizLanguages, resolveQuizLanguage, playableLanguages, translationIsComplete, translationProgress, withAllAcceptedAnswers } from './translations';

describe('quiz translations', () => {
  it.each(DEMO_QUIZZES.map((quiz) => [quiz.title, quiz] as const))('demo quiz %s is fully translated into Polish', (_title, quiz) => {
    expect(quizLanguages(quiz)).toEqual(['en', 'pl']);
    expect(translationIsComplete(quiz, 'pl')).toBe(true);
    expect(validateQuiz(quiz).quiz).toBeDefined();
  });

  it('switches language losslessly', () => {
    const pl = localizeQuiz(DEFAULT_DEMO_QUIZ, 'pl');
    expect(pl.language).toBe('pl');
    expect(pl.title).toBe('Quiz o koalach');
    expect(pl.questions.map((q) => q.correctOptionIndex)).toEqual(DEFAULT_DEMO_QUIZ.questions.map((q) => q.correctOptionIndex));
    const back = localizeQuiz(pl, 'en');
    expect(back.title).toBe(DEFAULT_DEMO_QUIZ.title);
    expect(back.questions.map((q) => q.text)).toEqual(DEFAULT_DEMO_QUIZ.questions.map((q) => q.text));
  });

  it('falls back to the base text for blank translated fields', () => {
    const quiz = { ...DEFAULT_DEMO_QUIZ, translations: { pl: emptyTranslation(DEFAULT_DEMO_QUIZ) } };
    expect(localizeQuiz(quiz, 'pl').title).toBe(DEFAULT_DEMO_QUIZ.title);
    expect(translationProgress(quiz, 'pl').done).toBe(0);
  });

  it('resolves unavailable languages to the base language', () => {
    expect(resolveQuizLanguage({ language: 'en' }, 'pl')).toBe('en');
    expect(resolveQuizLanguage(DEFAULT_DEMO_QUIZ, 'pl')).toBe('pl');
    expect(hasTranslations({ language: 'en' })).toBe(false);
  });

  it('rejects translations that do not fit the quiz', () => {
    const base = toQuizPackage(DEFAULT_DEMO_QUIZ);
    const wrongLength = { ...base, translations: { pl: { title: '', description: '', questions: { 'koala-q1': { text: '', options: ['a'] } } } } };
    expect(validateQuiz(wrongLength).error).toMatch(/same number/);
    const sameLanguage = { ...base, translations: { en: { title: 'x', description: '', questions: {} } } };
    expect(validateQuiz(sameLanguage).error).toMatch(/base language/);
  });

  it('prunes translations of removed questions', () => {
    const quiz = { ...DEFAULT_DEMO_QUIZ, questions: DEFAULT_DEMO_QUIZ.questions.slice(0, 2) };
    expect(Object.keys(pruneTranslations(quiz).translations!.pl!.questions)).toEqual(['koala-q1', 'koala-q2']);
  });

  it('survives export and import', () => {
    const roundTrip = validateQuiz(JSON.parse(JSON.stringify(toQuizPackage(DEFAULT_DEMO_QUIZ)))).quiz!;
    expect(roundTrip.translations?.pl?.title).toBe('Quiz o koalach');
  });
});

describe('translations at play time', () => {
  const room = (extra = {}) => ({
    phase: 'LOBBY' as const, quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, teams: [], teamMode: false, roundAnswers: 0,
    players: [
      { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0, language: 'pl' as const },
      { id: 'p2', token: 't2', nickname: 'Bob', score: 0, connected: true, correctAnswers: 0, reactionMs: 0, language: 'en' as const },
    ],
    ...extra,
  });

  it('shows each Player the quiz in their own language by default', () => {
    expect(toPlayerSnapshot(room(), 't1')!.quiz.title).toBe('Quiz o koalach');
    expect(toPlayerSnapshot(room(), 't2')!.quiz.title).toBe('Koala quiz');
  });

  it('shows the Room language to everyone when the Host asks for it', () => {
    expect(toPlayerSnapshot(room({ playerLanguage: 'ROOM' }), 't1')!.quiz.title).toBe('Koala quiz');
  });

  it('falls back to the Room language when the quiz lacks the Player language', () => {
    const plain = { ...DEFAULT_DEMO_QUIZ, translations: undefined };
    expect(toPlayerSnapshot(room({ quiz: plain }), 't1')!.quiz.title).toBe('Koala quiz');
  });

  it('keeps ordering answers identical in every language', () => {
    const [en, pl] = (['en', 'pl'] as const).map((language) => localizeQuiz(DEFAULT_DEMO_QUIZ, language).questions[2]);
    expect(correctAnswerCode(en)).toBe(correctAnswerCode(pl));
    expect(orderingDisplayOrder(en)).toEqual(orderingDisplayOrder(pl));
  });

  it('judges typed answers against every language', () => {
    const question = DEFAULT_DEMO_QUIZ.questions.find((entry) => entry.id === 'koala-q7')!;
    const merged = withAllAcceptedAnswers(DEFAULT_DEMO_QUIZ, question);
    expect(isAnswerCorrect(merged, 0, 'eukaliptus')).toBe(true);
    expect(isAnswerCorrect(merged, 0, 'Eucalyptus')).toBe(true);
    expect(isAnswerCorrect(question, 0, 'eukaliptus')).toBe(false);
  });
});

describe('copying translations', () => {
  const translations = {
    pl: { title: 'T', description: '', questions: { a: { text: 'Pytanie', options: ['x', 'y'] }, b: { text: 'Drugie', options: [] } } },
  };

  it('renames question ids and drops unmapped ones', () => {
    const result = remapTranslationIds(translations, new Map([['a', 'a2']]));
    expect(Object.keys(result?.pl?.questions ?? {})).toEqual(['a2']);
    expect(result?.pl?.questions.a2.text).toBe('Pytanie');
  });

  it('copies one question translation under a new id without touching the source', () => {
    const result = copyQuestionTranslation(translations, 'a', 'c');
    expect(result?.pl?.questions.c).toEqual(translations.pl.questions.a);
    expect(result?.pl?.questions.c).not.toBe(translations.pl.questions.a);
    expect(result?.pl?.questions.a).toBeDefined();
  });
});

describe('option translations follow the base answers', () => {
  const translations = { pl: { title: '', description: '', questions: { a: { text: 'P', options: ['a', 'b', 'c', 'd'] } } } };

  it('drops the translation of a removed answer and keeps the others aligned', () => {
    expect(reorderOptionTranslations(translations, 'a', [0, 2, 3])?.pl?.questions.a.options).toEqual(['a', 'c', 'd']);
  });

  it('follows a reordering', () => {
    expect(reorderOptionTranslations(translations, 'a', [1, 0, 2, 3])?.pl?.questions.a.options).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('translation regressions', () => {
  it('keeps the base accepted answers of a language free of other languages answers after a round trip', () => {
    const quiz = {
      title: 'T', description: '', language: 'en' as const,
      questions: [{ id: 'q', text: 'Q', options: [], kind: 'TEXT' as const, acceptedAnswers: ['a', 'b'] }],
      translations: { pl: { title: '', description: '', questions: { q: { text: 'P', options: [], acceptedAnswers: ['c'] } } } },
    };
    const pl = localizeQuiz(quiz, 'pl');
    expect(pl.questions[0].acceptedAnswers).toEqual(['c']);
    expect(localizeQuiz(pl, 'en').questions[0].acceptedAnswers).toEqual(['a', 'b']);
  });
});

describe('playableLanguages', () => {
  it('ignores a translation that is still entirely blank', () => {
    const blank = { ...DEFAULT_DEMO_QUIZ, translations: { pl: emptyTranslation(DEFAULT_DEMO_QUIZ) } };
    const based = { ...blank, language: 'en' as const };
    expect(quizLanguages(based)).toEqual(['en', 'pl']);
    expect(playableLanguages(based)).toEqual(['en']);
    expect(hasTranslations(based)).toBe(false);
    expect(resolveQuizLanguage(based, 'pl')).toBe('en');
  });
  it('keeps a translation with any translated text', () => {
    expect(playableLanguages(DEFAULT_DEMO_QUIZ)).toEqual(['en', 'pl']);
  });
});

describe('translations of spoken-answer parts', () => {
  const buzzer = DEMO_QUIZZES.find((quiz) => quiz.id === 'demo-buzzer')!;
  const part = (quiz: typeof buzzer) => quiz.questions.find((question) => question.id === 'buzzer-q2')!.parts!;

  it('shows the parts in the chosen language and gives them back on the way round', () => {
    const pl = localizeQuiz(buzzer, 'pl');
    expect(part(pl).map((entry) => entry.label)).toEqual(['Rodzaj', 'Gatunek']);
    const back = localizeQuiz(pl, 'en');
    expect(part(back)).toEqual(part(buzzer));
    expect(part(pl).map((entry) => entry.id)).toEqual(part(buzzer).map((entry) => entry.id));
  });

  it('keeps them when translations are pruned and drops parts that no longer exist', () => {
    expect(pruneTranslations(buzzer).translations?.pl?.questions['buzzer-q2']?.parts?.genus?.label).toBe('Rodzaj');
    const trimmed = { ...buzzer, questions: buzzer.questions.map((question) => question.id === 'buzzer-q2' ? { ...question, parts: question.parts!.slice(0, 1) } : question) };
    expect(Object.keys(pruneTranslations(trimmed).translations!.pl!.questions['buzzer-q2'].parts!)).toEqual(['genus']);
  });
});

describe('question ids that every object already has', () => {
  // JSON.parse, as an import does: in an object literal "__proto__" would set the prototype instead.
  it.each(['__proto__', 'constructor', 'toString'])('gives "%s" a fresh id and keeps its translation', (id) => {
    const quiz = validateQuiz(JSON.parse(`{"title":"T","questions":[{"id":"${id}","text":"Why?","options":["a","b"],"correctOptionIndex":0}],
      "translations":{"pl":{"title":"T","description":"","questions":{"${id}":{"text":"Czemu?","options":["a","b"]}}}}}`)).quiz!;
    expect(quiz.questions[0].id).not.toBe(id);
    expect(localizeQuiz(quiz, 'pl').questions[0].text).toBe('Czemu?');
    expect(translationProgress(quiz, 'pl')).toBeDefined();
  });

  it('keeps a quiz readable when such a question has no translation', () => {
    const quiz = validateQuiz({ title: 'T', translations: { pl: { title: 'T', description: '', questions: {} } },
      questions: [{ id: 'constructor', text: 'Why?', options: ['a', 'b'], correctOptionIndex: 0 }] }).quiz!;
    expect(localizeQuiz(quiz, 'pl').questions[0].text).toBe('Why?');
    expect(playableLanguages(quiz)).toContain('en');
  });
});
