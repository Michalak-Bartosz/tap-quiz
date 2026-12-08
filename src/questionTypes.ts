/**
 * Question kinds and the numeric answer encoding shared by Host and Players.
 *
 * Every answer travels as a single non-negative integer (`selectedOption`):
 *  - CHOICE / TRUE_FALSE: the index of the picked option.
 *  - ORDERING: the rank of the permutation the Player built, over the options
 *    exactly as the Player saw them (a deterministic shuffle of the authored
 *    order, so the correct order is never sent to Players).
 */

export const QUESTION_KINDS = ['CHOICE', 'TRUE_FALSE', 'ORDERING'] as const;
export type QuestionKind = typeof QUESTION_KINDS[number];

export const ORDERING_MIN_ITEMS = 2;
export const ORDERING_MAX_ITEMS = 4;

type QuestionLike = { id: string; text?: string; kind?: QuestionKind; options: string[]; correctOptionIndex: number };

export function questionKindOf(question: { kind?: QuestionKind }): QuestionKind {
  return question.kind ?? 'CHOICE';
}

function factorial(n: number): number {
  let result = 1;
  for (let i = 2; i <= n; i += 1) result *= i;
  return result;
}

/** Rank (0..n!-1) of a permutation of 0..n-1 in lexicographic order. */
export function encodeSequence(sequence: number[]): number {
  const remaining = sequence.map((_, index) => index);
  let code = 0;
  for (let position = 0; position < sequence.length; position += 1) {
    const at = remaining.indexOf(sequence[position]);
    if (at < 0) throw new Error('Not a permutation.');
    code += at * factorial(sequence.length - 1 - position);
    remaining.splice(at, 1);
  }
  return code;
}

/** Inverse of {@link encodeSequence}. */
export function decodeSequence(code: number, length: number): number[] {
  const remaining = Array.from({ length }, (_, index) => index);
  const sequence: number[] = [];
  let rest = code;
  for (let position = 0; position < length; position += 1) {
    const unit = factorial(length - 1 - position);
    const at = Math.floor(rest / unit);
    rest -= at * unit;
    sequence.push(remaining.splice(at, 1)[0]);
  }
  return sequence;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic, never-identity shuffle: `order[displayPosition]` is the index
 * of the authored item shown at that position to Players.
 */
export function orderingDisplayOrder(question: Pick<QuestionLike, 'id' | 'options'>): number[] {
  const count = question.options.length;
  const order = Array.from({ length: count }, (_, index) => index);
  let state = hashString(`${question.id}|${question.options.join('\u0000')}`) || 1;
  for (let i = count - 1; i > 0; i -= 1) {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
    const j = state % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((value, index) => value === index) && count > 1) order.push(order.shift() as number);
  return order;
}

/** Options as Players see them (shuffled for ORDERING, authored order otherwise). */
export function playerOptions(question: QuestionLike): string[] {
  if (questionKindOf(question) !== 'ORDERING') return question.options;
  return orderingDisplayOrder(question).map((index) => question.options[index]);
}

/** Number of distinct valid answer codes. */
export function answerCount(question: Pick<QuestionLike, 'kind' | 'options'>): number {
  return questionKindOf(question) === 'ORDERING' ? factorial(question.options.length) : question.options.length;
}

/** The answer code that is correct, in Player coordinates. */
export function correctAnswerCode(question: QuestionLike): number {
  if (questionKindOf(question) !== 'ORDERING') return question.correctOptionIndex;
  // Player must pick display positions in the order that restores 0..n-1.
  const display = orderingDisplayOrder(question);
  return encodeSequence(display.map((_, authored) => display.indexOf(authored)));
}

export function isAnswerCorrect(question: QuestionLike, selectedOption: number): boolean {
  return selectedOption === correctAnswerCode(question);
}
