import type { Quiz } from '../domain';
import { baseLanguageOf, localizeQuiz } from '../quiz/translations';
import type { Locale } from '../i18n';
import { beaverQuiz } from './beaverQuiz';
import { buzzerQuiz } from './buzzerQuiz';
import { koalaQuiz } from './koalaQuiz';
import { showdownQuiz } from './showdownQuiz';

/** The built-in demo quizzes in the order the library lists them; the first one is the default selection. */
export const DEMO_QUIZZES: readonly Quiz[] = [koalaQuiz, beaverQuiz, buzzerQuiz, showdownQuiz];
export const DEFAULT_DEMO_QUIZ: Quiz = koalaQuiz;
export const isDemoQuizId = (id: string): boolean => DEMO_QUIZZES.some((quiz) => quiz.id === id);

/** The demo quizzes carry a full Polish translation; this shows them in the UI language. */
export function localizedDemoQuizzes(locale: Locale): Quiz[] {
  return DEMO_QUIZZES.map((quiz) => baseLanguageOf(quiz) === locale ? quiz : localizeQuiz(quiz, locale));
}
