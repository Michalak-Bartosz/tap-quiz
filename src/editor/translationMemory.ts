import { questionKindOf, type AnswerPart, type Question } from '../domain';
import { QUIZ_LANGUAGES, reorderOptionTranslations, type QuizLanguage, type QuizTranslations } from '../quiz/translations';

/** Translated answers of the lists an author has moved away from, so a list that returns brings its translations back. */
export type OptionTranslationMemory = Map<string, Partial<Record<QuizLanguage, readonly string[]>>>;

/**
 * Translated answers after a question changed its type. They stay with the positions whose base answer is unchanged; a list that
 * was left for another type and comes back gets its translations back from `memory`; anything else starts empty.
 */
export function translationsAfterKindChange(translations: QuizTranslations, questionId: string, before: readonly string[], after: readonly string[], memory: OptionTranslationMemory): QuizTranslations {
  const key = (options: readonly string[]) => JSON.stringify([questionId, options]);
  const left: Partial<Record<QuizLanguage, readonly string[]>> = {};
  const known = memory.get(key(after));
  const kept = after.length <= before.length && after.every((option, index) => option === before[index]);
  const result: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = translations[language];
    if (!translation) continue;
    const entry = translation.questions[questionId];
    if (entry?.options.some((option) => option.trim())) left[language] = entry.options;
    const options = known?.[language] ?? (kept ? entry?.options : undefined);
    result[language] = entry
      ? { ...translation, questions: { ...translation.questions, [questionId]: { ...entry, options: after.map((_option, index) => options?.[index] ?? '') } } }
      : translation;
  }
  if (Object.keys(left).length) memory.set(key(before), left);
  return result;
}

/**
 * Translations without what was written for judged parts the author has removed: `artist` and `title` keep their ids, so a
 * part added again would otherwise start with the translation of the removed one.
 */
export function withoutRemovedParts(translations: QuizTranslations, questionId: string, before: readonly AnswerPart[], after: readonly AnswerPart[]): QuizTranslations {
  const removed = before.filter((part) => !after.some((kept) => kept.id === part.id)).map((part) => part.id);
  if (!removed.length) return translations;
  const result: QuizTranslations = {};
  for (const language of QUIZ_LANGUAGES) {
    const translation = translations[language];
    if (!translation) continue;
    const entry = translation.questions[questionId];
    result[language] = entry?.parts
      ? { ...translation, questions: { ...translation.questions, [questionId]: { ...entry, parts: Object.fromEntries(Object.entries(entry.parts).filter(([id]) => !removed.includes(id))) } } }
      : translation;
  }
  return result;
}

/**
 * What an edit of one question does to the translations: they follow moved and removed answers (`optionOrder[newIndex]` is the
 * index the answer had before), a change of type and removed judged parts. `undefined` when the edit leaves them as they are.
 */
export function translationsAfterEdit(translations: QuizTranslations | undefined, before: Question | undefined, after: Question, optionOrder: readonly number[] | undefined, memory: OptionTranslationMemory): QuizTranslations | undefined {
  if (!translations || !before) return undefined;
  if (optionOrder) return reorderOptionTranslations(translations, after.id, optionOrder);
  if (questionKindOf(before) !== questionKindOf(after)) return translationsAfterKindChange(translations, after.id, before.options, after.options, memory);
  return before.parts && after.parts ? withoutRemovedParts(translations, after.id, before.parts, after.parts) : undefined;
}
