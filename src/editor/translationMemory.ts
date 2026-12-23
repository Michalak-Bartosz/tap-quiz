import { QUIZ_LANGUAGES, type QuizLanguage, type QuizTranslations } from '../quiz/translations';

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
