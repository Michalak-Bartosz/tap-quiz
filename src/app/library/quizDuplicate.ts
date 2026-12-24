import { remapTranslationIds, resolvePendingUploads, toQuizPackage, type Quiz } from '../../domain';
import { quizColorFor, quizIconFor } from '../quizVisuals';
import type { Translate } from './quizExport';

/** Title for a duplicate: always ends with the suffix, trimming the original (by whole characters) to fit the 70-character limit. */
export function duplicateTitle(title: string, suffix: string, limit = 70): string {
  const tail = ` (${suffix})`;
  const room = Math.max(0, limit - [...tail].length);
  const chars = [...title];
  const head = chars.length > room ? `${chars.slice(0, Math.max(0, room - 1)).join('').trimEnd()}…` : title;
  return `${head}${tail}`;
}

/** A copy of a quiz with new ids for it and its questions (translations and pending uploads follow the new ids). */
export function buildQuizCopy(quiz: Quiz, t: Translate): Quiz {
  const idMap = new Map(quiz.questions.map((question) => [question.id, crypto.randomUUID()]));
  const pending = resolvePendingUploads(quiz).map((item) => ({ ...item, questionId: idMap.get(item.questionId) ?? item.questionId }));
  return {
    // Everything that is part of the quiz itself, whatever it holds; the dates and ids are the copy's own.
    ...toQuizPackage(quiz),
    id: crypto.randomUUID(),
    title: duplicateTitle(quiz.title || t('untitledQuiz'), t('duplicateSuffix')),
    icon: quizIconFor(quiz),
    color: quizColorFor(quiz),
    ...(quiz.translations ? { translations: remapTranslationIds(quiz.translations, idMap) } : {}),
    questions: structuredClone(quiz.questions).map((question) => ({ ...question, id: idMap.get(question.id) ?? crypto.randomUUID() })),
    ...(pending.length ? { pendingMediaUploads: pending } : {}),
  };
}
