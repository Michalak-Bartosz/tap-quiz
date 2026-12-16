/** How a quiz written by an assistant lands in the quiz being edited: replacing it, or adding questions to it. */
import type { Question, Quiz } from '../../domain';
import { emptyTranslation, type QuizTranslations } from '../../quiz/translations';
import type { PromptTarget } from '../../ai/promptSettings';

const MAX_LISTED = 60;
const MAX_LISTED_LENGTH = 120;

/** A question nobody has written anything into yet (what a new quiz starts with). */
export const isBlankQuestion = (question: Question): boolean => !question.text.trim() && question.options.every((option) => !option.trim());
export const isBlankQuiz = (quiz: Quiz): boolean => !quiz.title.trim() && quiz.questions.every(isBlankQuestion);

/** What the prompt says about the quiz that is being extended. */
export function promptTarget(quiz: Quiz, translations: Quiz['language'][]): PromptTarget {
  return {
    title: quiz.title,
    language: quiz.language ?? 'en',
    translations: translations.filter((language): language is NonNullable<Quiz['language']> => !!language),
    questions: quiz.questions.filter((question) => !isBlankQuestion(question)).slice(0, MAX_LISTED).map((question) => question.text.trim().slice(0, MAX_LISTED_LENGTH)),
  };
}

/** The assistant's quiz becomes the edited one; only the id stays, so saving still updates the same library entry. */
export function replaceWithGenerated(quiz: Quiz, generated: Quiz): Quiz {
  return { ...generated, id: quiz.id };
}

/**
 * The generated questions are appended (a blank placeholder question is dropped). They get fresh ids, and the translations
 * the quiz already has are extended with what the assistant wrote, or with empty entries to fill in later.
 */
export function appendGenerated(quiz: Quiz, generated: Quiz): Quiz {
  const kept = quiz.questions.filter((question) => !isBlankQuestion(question));
  const incoming = generated.questions.map((question) => ({ from: question.id, question: { ...structuredClone(question), id: crypto.randomUUID() } }));
  const dropped = quiz.questions.filter(isBlankQuestion).map((question) => question.id);
  const translations: QuizTranslations | undefined = quiz.translations
    ? Object.fromEntries(Object.entries(quiz.translations).map(([language, existing]) => {
      const written = generated.translations?.[language as keyof QuizTranslations];
      const empty = emptyTranslation({ title: '', description: '', questions: incoming.map((entry) => entry.question) });
      const questions = Object.fromEntries(Object.entries(existing.questions).filter(([id]) => !dropped.includes(id)));
      for (const { from, question } of incoming) questions[question.id] = written?.questions[from] ?? empty.questions[question.id];
      return [language, { ...existing, questions }];
    }))
    : undefined;
  const { translations: _old, ...rest } = quiz;
  return {
    ...rest,
    title: quiz.title.trim() ? quiz.title : generated.title,
    description: quiz.description.trim() ? quiz.description : generated.description,
    questions: [...kept, ...incoming.map((entry) => entry.question)],
    ...(translations ? { translations } : {}),
  };
}
