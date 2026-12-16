import { demoQuiz, demoQuizTwo, localizeQuiz, type Quiz } from '../domain';
import type { Locale } from '../i18n';

/** The demo quizzes carry a full Polish translation; this shows them in the UI language. */
export function localizedDemoQuizzes(locale: Locale): [Quiz, Quiz] {
  return [localizeQuiz(demoQuiz, locale), localizeQuiz(demoQuizTwo, locale)];
}
