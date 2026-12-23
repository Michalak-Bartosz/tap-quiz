/**
 * Translations of a quiz's content. A quiz has a base language (`language`) and optional
 * translations of its title, description and per-question texts, keyed by question id so they
 * survive reordering. Answer order never changes between languages, so a Player's answer code
 * means the same thing in every language.
 */
import { z } from './zod';
import { PART_LABEL_MAX_LENGTH, PART_VALUE_MAX_LENGTH, TEXT_MAX_ACCEPTED, TEXT_MAX_LENGTH, questionKindOf } from './questionTypes';

export const QUIZ_LANGUAGES = ['en', 'pl'] as const;
export type QuizLanguage = typeof QUIZ_LANGUAGES[number];
const DEFAULT_QUIZ_LANGUAGE: QuizLanguage = 'en';

/** What the Host reads for one part of a spoken answer, in this language. */
const translatedPartSchema = z.object({
  label: z._default(z.string().check(z.trim()).check(z.maxLength(PART_LABEL_MAX_LENGTH)), ''),
  value: z._default(z.string().check(z.trim()).check(z.maxLength(PART_VALUE_MAX_LENGTH)), ''),
});
const translatedQuestionSchema = z.object({
  text: z._default(z.string().check(z.trim()).check(z.maxLength(300)), ''),
  options: z._default(z.array(z.string().check(z.trim()).check(z.maxLength(150))).check(z.maxLength(4)), []),
  acceptedAnswers: z.optional(z.array(z.string().check(z.trim()).check(z.maxLength(TEXT_MAX_LENGTH))).check(z.maxLength(TEXT_MAX_ACCEPTED))),
  /** Spoken-answer questions: the Host's parts (label and correct value), keyed by part id. */
  parts: z.optional(z.record(z.string(), translatedPartSchema)),
});
const quizTranslationSchema = z.object({
  title: z._default(z.string().check(z.trim()).check(z.maxLength(70)), ''),
  description: z._default(z.string().check(z.trim()).check(z.maxLength(180)), ''),
  questions: z._default(z.record(z.string(), translatedQuestionSchema), {}),
});
export const quizTranslationsSchema = z.partialRecord(z.enum(QUIZ_LANGUAGES), quizTranslationSchema);

export type TranslatedQuestion = z.infer<typeof translatedQuestionSchema>;
export type QuizTranslation = z.infer<typeof quizTranslationSchema>;
export type QuizTranslations = z.infer<typeof quizTranslationsSchema>;

type QuestionLike = {
  id: string; text: string; options: string[]; kind?: Parameters<typeof questionKindOf>[0]['kind'];
  acceptedAnswers?: string[];
  parts?: { id: string; label: string; value: string }[];
};
export type TranslatableQuiz = {
  title: string;
  description: string;
  language?: QuizLanguage;
  translations?: QuizTranslations;
  questions: QuestionLike[];
};

export const baseLanguageOf = (quiz: Pick<TranslatableQuiz, 'language'>): QuizLanguage =>
  quiz.language ?? DEFAULT_QUIZ_LANGUAGE;

/** Languages a quiz can be played in: the base language first, then every translation. */
export function quizLanguages(quiz: Pick<TranslatableQuiz, 'language' | 'translations'>): QuizLanguage[] {
  const base = baseLanguageOf(quiz);
  return [base, ...QUIZ_LANGUAGES.filter((language) => language !== base && quiz.translations?.[language])];
}

/**
 * Languages worth offering when playing: a translation that was added but is still entirely blank would only show the
 * base language again, so it does not count (the editor still lists it through `quizLanguages`).
 */
type LanguageSource = Pick<TranslatableQuiz, 'language' | 'translations'> & Partial<TranslatableQuiz>;
export function playableLanguages(quiz: LanguageSource): QuizLanguage[] {
  const base = baseLanguageOf(quiz);
  const languages = quizLanguages(quiz);
  if (languages.length < 2 || !quiz.questions) return languages;
  return languages.filter((language) => language === base || translationProgress(quiz as TranslatableQuiz, language).done > 0);
}

export function hasTranslations(quiz: LanguageSource): boolean {
  return playableLanguages(quiz).length > 1;
}

/** A language the quiz can be played in, preferring `wanted` and falling back to the base language. */
export function resolveQuizLanguage(quiz: LanguageSource, wanted?: string): QuizLanguage {
  const available = playableLanguages(quiz);
  return available.find((language) => language === wanted) ?? available[0];
}

const filled = (value: string | undefined): value is string => (value ?? '').trim() !== '';

/** Empty (all blank) translation skeleton matching the quiz structure. */
export function emptyTranslation(quiz: TranslatableQuiz): QuizTranslation {
  return {
    title: '',
    description: '',
    questions: Object.fromEntries(quiz.questions.map((question) => [question.id, {
      text: '',
      options: question.options.map(() => ''),
      ...(questionKindOf(question) === 'TEXT' ? { acceptedAnswers: [] } : {}),
    }])),
  };
}

/** How many translatable fields of the base content the language already covers. */
export function translationProgress(quiz: TranslatableQuiz, language: QuizLanguage): { done: number; total: number } {
  if (language === baseLanguageOf(quiz)) return { done: 1, total: 1 };
  const translation = quiz.translations?.[language];
  let done = 0;
  let total = 0;
  const count = (isDone: boolean) => { total += 1; if (isDone) done += 1; };
  count(filled(translation?.title));
  if (filled(quiz.description)) count(filled(translation?.description));
  for (const question of quiz.questions) {
    const entry = translation?.questions[question.id];
    count(filled(entry?.text));
    if (questionKindOf(question) === 'TEXT') {
      count((entry?.acceptedAnswers ?? []).some(filled));
    } else {
      question.options.forEach((_option, index) => count(filled(entry?.options[index])));
    }
    for (const part of question.parts ?? []) {
      count(filled(entry?.parts?.[part.id]?.label));
      count(filled(entry?.parts?.[part.id]?.value));
    }
  }
  return { done, total };
}

export const translationIsComplete = (quiz: TranslatableQuiz, language: QuizLanguage): boolean => {
  const { done, total } = translationProgress(quiz, language);
  return done === total;
};

/**
 * Returns the quiz with `language` as its base language. Blank translated fields fall back to the
 * current base content. The previous base content becomes a translation, so the result can be
 * localized again into any language without loss.
 */
export function localizeQuiz<T extends TranslatableQuiz>(quiz: T, language: QuizLanguage): T {
  const base = baseLanguageOf(quiz);
  const target = quiz.translations?.[language];
  if (language === base || !target) return quiz;
  const pick = (translated: string | undefined, original: string) => filled(translated) ? translated : original;
  const questions = quiz.questions.map((question) => {
    const entry = target.questions[question.id];
    if (!entry) return question;
    const accepted = (entry.acceptedAnswers ?? []).filter(filled);
    return {
      ...question,
      text: pick(entry.text, question.text),
      options: question.options.map((option, index) => pick(entry.options[index], option)),
      ...(question.acceptedAnswers && accepted.length ? { acceptedAnswers: accepted } : {}),
      ...(question.parts ? { parts: question.parts.map((part) => ({
        ...part,
        label: pick(entry.parts?.[part.id]?.label, part.label),
        value: pick(entry.parts?.[part.id]?.value, part.value),
      })) } : {}),
    };
  });
  const former: QuizTranslation = {
    title: quiz.title,
    description: quiz.description,
    questions: Object.fromEntries(quiz.questions.map((question) => [question.id, {
      text: question.text,
      options: question.options,
      ...(question.acceptedAnswers ? { acceptedAnswers: question.acceptedAnswers } : {}),
      ...(question.parts ? { parts: Object.fromEntries(question.parts.map((part) => [part.id, { label: part.label, value: part.value }])) } : {}),
    }])),
  };
  const { [language]: _used, ...others } = quiz.translations ?? {};
  return {
    ...quiz,
    language,
    title: pick(target.title, quiz.title),
    description: pick(target.description, quiz.description),
    questions,
    translations: { ...others, [base]: former },
  };
}


/**
 * The question with the accepted answers of every language, so a Player who types an answer in
 * their own language is judged against all of them. The base language's answers stay first.
 */
export function withAllAcceptedAnswers<Q extends QuestionLike>(quiz: Pick<TranslatableQuiz, 'translations'>, question: Q): Q {
  if (!question.acceptedAnswers) return question;
  const merged = [...question.acceptedAnswers];
  for (const translation of Object.values(quiz.translations ?? {})) {
    for (const answer of translation?.questions[question.id]?.acceptedAnswers ?? []) {
      if (filled(answer) && !merged.includes(answer)) merged.push(answer);
    }
  }
  return { ...question, acceptedAnswers: merged };
}

/** Drops translation entries of removed questions and slots that no longer match the base answers. */
export function pruneTranslations<T extends TranslatableQuiz>(quiz: T): T {
  if (!quiz.translations) return quiz;
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  const translations: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = quiz.translations[language];
    if (!translation || language === baseLanguageOf(quiz)) continue;
    translations[language] = {
      ...translation,
      questions: Object.fromEntries(Object.entries(translation.questions).flatMap(([id, entry]) => {
        const question = byId.get(id);
        if (!question) return [];
        const options = question.options.map((_option, index) => entry.options[index] ?? '');
        const isText = questionKindOf(question) === 'TEXT';
        return [[id, {
          text: entry.text,
          options,
          ...(isText ? { acceptedAnswers: entry.acceptedAnswers ?? [] } : {}),
          ...(question.parts && entry.parts
            ? { parts: Object.fromEntries(question.parts.flatMap((part) => entry.parts?.[part.id] ? [[part.id, entry.parts[part.id]]] : [])) }
            : {}),
        }]];
      })),
    };
  }
  const { translations: _old, ...rest } = quiz;
  return Object.keys(translations).length ? { ...rest, translations } as T : rest as T;
}

/** Translations with question ids renamed through `idMap`; entries of unmapped ids are dropped. */
export function remapTranslationIds(translations: QuizTranslations | undefined, idMap: ReadonlyMap<string, string>): QuizTranslations | undefined {
  if (!translations) return undefined;
  const result: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = translations[language];
    if (!translation) continue;
    result[language] = {
      ...structuredClone(translation),
      questions: Object.fromEntries(Object.entries(translation.questions).flatMap(([id, entry]) => {
        const next = idMap.get(id);
        return next ? [[next, structuredClone(entry)]] : [];
      })),
    };
  }
  return result;
}

/** Gives question `toId` the same translations as question `fromId`. */
export function copyQuestionTranslation(translations: QuizTranslations | undefined, fromId: string, toId: string): QuizTranslations | undefined {
  if (!translations) return undefined;
  const result: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = translations[language];
    if (!translation) continue;
    const entry = translation.questions[fromId];
    result[language] = entry
      ? { ...translation, questions: { ...translation.questions, [toId]: structuredClone(entry) } }
      : translation;
  }
  return result;
}

/**
 * Keeps translated answers attached to their base answers after the base options were removed or
 * reordered: `order[newIndex]` is the index the option had before.
 */
export function reorderOptionTranslations(translations: QuizTranslations | undefined, questionId: string, order: readonly number[]): QuizTranslations | undefined {
  if (!translations) return undefined;
  const result: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = translations[language];
    if (!translation) continue;
    const entry = translation.questions[questionId];
    result[language] = entry && entry.options.length
      ? { ...translation, questions: { ...translation.questions, [questionId]: { ...entry, options: order.map((from) => entry.options[from] ?? '') } } }
      : translation;
  }
  return result;
}

/**
 * Option order to pass to `reorderOptionTranslations` when a question changed kind: translated
 * answers survive only when the base answers were kept as they were, otherwise they are cleared.
 */
export function optionOrderAfterKindChange(before: Pick<QuestionLike, 'options'>, after: Pick<QuestionLike, 'options'>): number[] {
  const kept = after.options.length <= before.options.length && after.options.every((option, index) => option === before.options[index]);
  return kept ? after.options.map((_option, index) => index) : [];
}
