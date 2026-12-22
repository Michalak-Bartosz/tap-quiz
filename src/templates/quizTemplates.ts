import type { Quiz } from '../domain';
import type { Locale } from '../i18n';
import { baseLanguageOf, localizeQuiz } from '../quiz/translations';
import { generalTemplate } from './generalTemplate';
import { musicTemplate } from './musicTemplate';
import { partyTemplate } from './partyTemplate';
import { sprintTemplate } from './sprintTemplate';

export type QuizTemplate = { id: string; quiz: Omit<Quiz, 'id'> };

/** The starting points offered for a new quiz, in display order. Each is a complete, valid quiz with a Polish translation. */
export const QUIZ_TEMPLATES: readonly QuizTemplate[] = [
  { id: 'general', quiz: generalTemplate },
  { id: 'party', quiz: partyTemplate },
  { id: 'music', quiz: musicTemplate },
  { id: 'sprint', quiz: sprintTemplate },
];

/** The template as a new quiz in the UI language (the other language stays as a translation), with its own copy of everything. */
export function instantiateTemplate(template: QuizTemplate, id: string, locale: Locale): Quiz {
  const quiz = { ...structuredClone(template.quiz), id };
  return baseLanguageOf(quiz) === locale ? quiz : localizeQuiz(quiz, locale);
}

/** A template's title and description in the UI language, for the picker. */
export function templateLabel(template: QuizTemplate, locale: Locale): { title: string; description: string } {
  const { title, description } = baseLanguageOf(template.quiz) === locale ? template.quiz : template.quiz.translations?.[locale] ?? template.quiz;
  return { title, description };
}
