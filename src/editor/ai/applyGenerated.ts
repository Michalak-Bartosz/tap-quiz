/** How a quiz written by an assistant lands in the quiz being edited: replacing it, or adding questions to it. */
import { questionKindOf, type Question, type Quiz } from '../../domain';
import { emptyTranslation, localizeQuiz, type QuizTranslations } from '../../quiz/translations';
import type { PromptTarget } from '../../ai/promptSettings';

const MAX_LISTED = 60;
const MAX_LISTED_LENGTH = 120;

/**
 * A question nobody has written anything into yet (what a new quiz starts with). True and false are filled in by the type
 * itself, so they are not the author's writing; answers typed elsewhere and attached media are.
 */
function isBlankQuestion(question: Question): boolean {
  const written = [
    question.text,
    ...(questionKindOf(question) === 'TRUE_FALSE' ? [] : question.options),
    ...(question.acceptedAnswers ?? []),
    ...(question.parts ?? []).flatMap((part) => [part.label, part.value]),
    question.imageUrl, question.audioUrl, question.youtubeVideoId, question.uploadedMediaId,
  ];
  return written.every((value) => !value?.trim());
}
export const isBlankQuiz = (quiz: Quiz): boolean => !quiz.title.trim() && quiz.questions.every(isBlankQuestion);

/** What the prompt says about the quiz that is being extended. */
export function promptTarget(quiz: Quiz, translations: Quiz['language'][]): PromptTarget {
  return {
    title: quiz.title,
    language: quiz.language ?? 'en',
    translations: translations.filter((language): language is NonNullable<Quiz['language']> => !!language),
    questions: quiz.questions.filter((question) => question.text.trim()).slice(0, MAX_LISTED).map((question) => question.text.trim().slice(0, MAX_LISTED_LENGTH)),
  };
}

/**
 * The quiz of an assistant or of a template becomes the edited one; its place in the library stays (the id, so saving updates the same entry,
 * the date the cards are ordered by, and the version it was made from, so a save notices a newer one).
 */
export function replaceWithGenerated(quiz: Quiz, generated: Quiz): Quiz {
  const { id, createdAt, updatedAt } = quiz;
  return { ...generated, id, ...(createdAt === undefined ? {} : { createdAt }), ...(updatedAt === undefined ? {} : { updatedAt }) };
}

/**
 * The generated questions are appended (a blank placeholder question is dropped). They get fresh ids, and the translations
 * the quiz already has are extended with what the assistant wrote, or with empty entries to fill in later.
 */
export function appendGenerated(quiz: Quiz, reply: Quiz): Quiz {
  // A reply written in one of the quiz's other languages still lands in its base language when it carries that one too.
  const generated = localizeQuiz(reply, quiz.language ?? 'en');
  const kept = quiz.questions.filter((question) => !isBlankQuestion(question));
  const incoming = generated.questions.map((question) => ({ from: question.id, question: { ...structuredClone(question), id: crypto.randomUUID() } }));
  const dropped = quiz.questions.filter(isBlankQuestion).map((question) => question.id);
  const translations: QuizTranslations | undefined = quiz.translations
    ? Object.fromEntries(Object.entries(quiz.translations).map(([language, existing]) => {
      const written = generated.translations?.[language as keyof QuizTranslations];
      const empty = emptyTranslation({ title: '', description: '', questions: incoming.map((entry) => entry.question) });
      const questions = Object.fromEntries(Object.entries(existing.questions).filter(([id]) => !dropped.includes(id)));
      for (const { from, question } of incoming) questions[question.id] = written?.questions[from] ?? empty.questions[question.id];
      // A title or description the reply gives the quiz comes with its translation.
      const title = !quiz.title.trim() && !existing.title.trim() ? written?.title ?? '' : existing.title;
      const description = !quiz.description.trim() && !existing.description.trim() ? written?.description ?? '' : existing.description;
      return [language, { ...existing, title, description, questions }];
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
