import { ORDERING_MAX_ITEMS, questionKindOf, type Question, type QuestionKind } from '../domain';
import { changeQuestionKind, withoutTileDrop } from './questionOps';

/** What a question looked like in the types the author has left, so looking at another type never costs any work. */
export type KindMemory = {
  readonly left: Readonly<Partial<Record<QuestionKind, Question>>>;
  /** Set when a type changed who answers by itself (a spoken answer needs the buzzer); undone with the next type that allows it. */
  readonly delivery?: { readonly forced: Question['delivery']; readonly before: Question };
};

export const EMPTY_KIND_MEMORY: KindMemory = { left: {} };

const written = (question: Question | undefined): question is Question => Boolean(question?.options.some((option) => option.trim()));
const sameTexts = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((text, i) => text === b[i]);

/** Switches the type and puts back what the author had already entered for it. */
export function switchKind(question: Question, next: QuestionKind, labels: { trueLabel: string; falseLabel: string }, memory: KindMemory): { question: Question; memory: KindMemory } {
  const kind = questionKindOf(question);
  if (kind === next) return { question, memory };
  const left = { ...memory.left, [kind]: question };
  // The author may have picked another delivery since: then there is nothing to undo.
  const kept = memory.delivery?.forced === question.delivery ? memory.delivery : undefined;
  const changed = withDeliveryBack(withAnswersBack(changeQuestionKind(question, next, labels), left), kept);
  const delivery = changed.delivery === question.delivery ? kept
    : kept && changed.delivery === kept.before.delivery ? undefined
      : { forced: changed.delivery, before: kept?.before ?? question };
  return { question: changed, memory: { left, delivery } };
}

function withAnswersBack(question: Question, left: KindMemory['left']): Question {
  const kind = questionKindOf(question);
  const own = left[kind];
  switch (kind) {
    case 'SLIDER': return own?.slider ? { ...question, slider: own.slider } : question;
    case 'TEXT': return own?.acceptedAnswers ? { ...question, acceptedAnswers: own.acceptedAnswers } : question;
    case 'ORAL': return own?.parts ? { ...question, parts: own.parts } : question;
    case 'TRUE_FALSE': return own ? { ...question, correctOptionIndex: own.correctOptionIndex } : question;
    default: {
      // Choice, multi-answer and ordering share their list. Texts that just came along win; otherwise the last written list returns.
      const source = written(question) ? question : [own, left.CHOICE, left.MULTI, left.ORDERING].find(written);
      if (!source) return question;
      const options = kind === 'ORDERING' ? source.options.slice(0, ORDERING_MAX_ITEMS) : source.options;
      if (kind === 'MULTI') {
        const marked = left.MULTI && sameTexts(left.MULTI.options, options) ? left.MULTI.correctOptionIndexes
          : question.correctOptionIndexes;
        return { ...question, options: [...options], correctOptionIndexes: [...marked ?? []].filter((index) => index < options.length) };
      }
      if (kind !== 'CHOICE') return { ...question, options: [...options], correctOptionIndex: 0 };
      const marked = left.CHOICE && sameTexts(left.CHOICE.options, options) ? left.CHOICE.correctOptionIndex : question.correctOptionIndex;
      return { ...question, options: [...options], correctOptionIndex: Math.min(marked, options.length - 1) };
    }
  }
}

function withDeliveryBack(question: Question, delivery: KindMemory['delivery']): Question {
  if (!delivery) return question;
  const { delivery: who, buzzer, single } = delivery.before;
  const kind = questionKindOf(question);
  if (kind === 'ORAL' || (who === 'buzzer' && (kind === 'SLIDER' || kind === 'ORDERING'))) return question;
  const { delivery: _delivery, buzzer: _buzzer, single: _single, ...rest } = question;
  const restored = { ...rest, ...(who ? { delivery: who } : {}), ...(buzzer ? { buzzer } : {}), ...(single ? { single } : {}) };
  // The settings were made for tiles; the type they come back to may have none.
  return kind === 'CHOICE' ? restored : withoutTileDrop(restored);
}
