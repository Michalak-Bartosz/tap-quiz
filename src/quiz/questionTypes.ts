/**
 * Question kinds and the numeric answer encoding shared by Host and Players.
 *
 * Every answer travels as a single non-negative integer (`selectedOption`):
 *  - CHOICE / TRUE_FALSE: the index of the picked option.
 *  - MULTI: the picked options as a bit mask minus one (see `encodeChoices`).
 *  - ORDERING: the rank of the permutation the Player built, over the options
 *    exactly as the Player saw them (a deterministic shuffle of the authored
 *    order, so the correct order is never sent to Players).
 *  - SLIDER: the step index of the picked value (`min + index * step`).
 *  - TEXT: always 0; the typed answer travels beside it as a short string.
 */

/** Kinds an author can pick and a Player answers in the app; each is scored automatically. */
export const QUESTION_KINDS = ['CHOICE', 'MULTI', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT'] as const;
export type AutoKind = typeof QUESTION_KINDS[number];
/**
 * ORAL: the answer is said aloud and judged by the Host, so there is nothing to send or score automatically (answer code
 * 0, never correct on its own). It is only played with a `delivery` other than `all` (someone is picked or buzzes in).
 */
const ORAL_KIND = 'ORAL';
export const ALL_QUESTION_KINDS = [...QUESTION_KINDS, ORAL_KIND] as const;
export type QuestionKind = typeof ALL_QUESTION_KINDS[number];

/**
 * Who answers a question: everybody within the time (`all`, the classic game), the first Player to buzz in (`buzzer`) or one
 * Player picked for the question (`single`).
 */
export const DELIVERIES = ['all', 'buzzer', 'single'] as const;
export type Delivery = typeof DELIVERIES[number];
export const SINGLE_PICKS = ['host', 'rotate', 'random', 'nominated'] as const;
export const ORAL_MAX_PARTS = 6;
export const PART_LABEL_MAX_LENGTH = 40;
export const PART_VALUE_MAX_LENGTH = 100;

export function deliveryOf(question: { delivery?: Delivery }): Delivery {
  return question.delivery ?? 'all';
}

/** MULTI questions have at least this many correct answers; with one it is an ordinary choice. */
export const MULTI_MIN_CORRECT = 2;
export const ORDERING_MIN_ITEMS = 2;
export const ORDERING_MAX_ITEMS = 4;

const SLIDER_MAX_STEPS = 1000;
/** Seconds the Player with the floor has when the question does not say. */
export const DEFAULT_BUZZ_ANSWER_SEC = 15;
export const TEXT_MAX_LENGTH = 60;
/** The longest reveal text sent to phones (a spoken answer can have several long parts). */
export const CORRECT_TEXT_MAX_LENGTH = 200;
export const TEXT_MAX_ACCEPTED = 10;

type SliderConfig = {
  min: number; max: number; step: number; correct: number; tolerance: number;
  /** Points for closeness: a miss still earns a share that falls to nothing this far from the correct value. Left out, only a hit scores. */
  closeRange?: number;
};
/** The part of a slider every Player may see; the correct value, tolerance and close range stay on the Host. */
export type PublicSliderConfig = Pick<SliderConfig, 'min' | 'max' | 'step'> & {
  /** Set when closer answers earn more, so the question can say so. */
  closeness?: boolean;
};

type QuestionLike = {
  id: string;
  text?: string;
  kind?: QuestionKind;
  options: string[];
  correctOptionIndex: number;
  correctOptionIndexes?: number[];
  slider?: SliderConfig;
  acceptedAnswers?: string[];
  parts?: Array<{ value: string }>;
};

export function questionKindOf(question: { kind?: QuestionKind }): QuestionKind {
  return question.kind ?? 'CHOICE';
}

/** Kinds answered on the answer tiles. */
export function hasAnswerTiles(kind: QuestionKind): boolean {
  return kind === 'CHOICE' || kind === 'MULTI' || kind === 'TRUE_FALSE';
}

/** The answer code of a set of picked options (MULTI). Picking nothing is not an answer and gives -1. */
export function encodeChoices(indexes: readonly number[]): number {
  return indexes.reduce((mask, index) => mask | (1 << index), 0) - 1;
}

/** Inverse of {@link encodeChoices}: the picked option indexes in ascending order. */
export function decodeChoices(code: number): number[] {
  const mask = code + 1;
  const indexes: number[] = [];
  for (let index = 0; mask >> index > 0; index += 1) if (mask & (1 << index)) indexes.push(index);
  return indexes;
}

/** The options an answer code picks, on a question answered on the tiles. */
export function pickedOptions(kind: QuestionKind, code: number): number[] {
  return kind === 'MULTI' ? decodeChoices(code) : [code];
}

/** The options marked correct, on a question answered on the tiles. */
export function correctOptions(question: Pick<QuestionLike, 'kind' | 'correctOptionIndex' | 'correctOptionIndexes'>): number[] {
  return questionKindOf(question) === 'MULTI' ? question.correctOptionIndexes ?? [] : [question.correctOptionIndex];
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
  let state = hashString(`${question.id}|${count}`) || 1;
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
export function answerCount(question: Pick<QuestionLike, 'kind' | 'options'> & { slider?: PublicSliderConfig }): number {
  switch (questionKindOf(question)) {
    case 'ORDERING': return factorial(question.options.length);
    case 'MULTI': return 2 ** question.options.length - 1;
    case 'SLIDER': return question.slider ? sliderStepCount(question.slider) + 1 : 1;
    case 'TEXT':
    case 'ORAL': return 1;
    default: return question.options.length;
  }
}

/** Size of the answer set: the option count, or the number of answer codes for option-less kinds. */
export function questionSlotCount(question: Pick<QuestionLike, 'kind' | 'options'> & { slider?: PublicSliderConfig }): number {
  return question.options.length > 0 ? question.options.length : answerCount(question);
}

/** Number of steps between min and max (the slider has one more position than that). */
export function sliderStepCount(slider: PublicSliderConfig): number {
  return Math.round((slider.max - slider.min) / slider.step);
}

/** Whether min, max and step form a slider with a sane, evenly divided track. */
export function sliderTrackIsValid(slider: PublicSliderConfig): boolean {
  if (![slider.min, slider.max, slider.step].every(Number.isFinite) || slider.step <= 0 || slider.max <= slider.min) return false;
  const steps = (slider.max - slider.min) / slider.step;
  return steps <= SLIDER_MAX_STEPS && Math.abs(steps - Math.round(steps)) < 1e-9;
}

/** Decimal places needed to write `value` exactly, also for exponent notation such as 1e-7 or 1.5e-9. */
function decimalPlaces(value: number): number {
  const [mantissa = '', exponent = '0'] = String(value).toLowerCase().split('e');
  return Math.min(100, Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent)));
}

export function sliderValueAt(slider: PublicSliderConfig, index: number): number {
  return Number((slider.min + index * slider.step).toFixed(Math.max(decimalPlaces(slider.step), decimalPlaces(slider.min))));
}

export function sliderIndexOf(slider: PublicSliderConfig, value: number): number {
  return Math.min(sliderStepCount(slider), Math.max(0, Math.round((value - slider.min) / slider.step)));
}

/**
 * Lower-cases, strips diacritics (including letters NFD cannot split, such as ł),
 * drops punctuation and collapses whitespace so "  Zażółć,  GĘŚLĄ " equals "zazolc gesla".
 */
export function normalizeAnswerText(value: string): string {
  const folded = value
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[łŁ]/g, 'l').replace(/[øØ]/g, 'o').replace(/[đĐ]/g, 'd').replace(/ß/g, 'ss').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe')
    .toLowerCase()
    // Keep what tells answers apart: "-5" is not "5", "C#" and "C++" are not "C".
    .replace(/(^|\s)[-\u2212](?=\p{N})/gu, '$1minus ')
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    // Apostrophes join ("Newton's" = "Newtons"); thousands separators vanish ("1 000" = "1,000" = "1000"); dots inside abbreviations too ("U.S.A." = "USA").
    .replace(/['\u2019\u2018`]/g, '')
    .replace(/(?<=\d)[ ,\u00a0\u202f](?=\d{3}(?!\d))/gu, '')
    .replace(/(?<=\p{L})\.(?=\p{L})/gu, '');
  return folded.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** A typed answer as accepted on the wire: trimmed, non-empty, bounded; otherwise null. */
export function cleanSubmittedText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= TEXT_MAX_LENGTH ? trimmed : null;
}

function textMatchesAccepted(text: string, accepted: string[]): boolean {
  const candidate = normalizeAnswerText(text);
  return candidate !== '' && accepted.some((answer) => normalizeAnswerText(answer) === candidate);
}

/** The answer code that is correct, in Player coordinates. */
export function correctAnswerCode(question: QuestionLike): number {
  const kind = questionKindOf(question);
  if (kind === 'SLIDER') return question.slider ? sliderIndexOf(question.slider, question.slider.correct) : 0;
  if (kind === 'TEXT' || kind === 'ORAL') return 0;
  if (kind === 'MULTI') return encodeChoices(question.correctOptionIndexes ?? []);
  if (kind !== 'ORDERING') return question.correctOptionIndex;
  // Player must pick display positions in the order that restores 0..n-1.
  const display = orderingDisplayOrder(question);
  return encodeSequence(display.map((_, authored) => display.indexOf(authored)));
}

export function isAnswerCorrect(question: QuestionLike, selectedOption: number, text?: string): boolean {
  const kind = questionKindOf(question);
  // An oral answer is judged by the Host, never by comparing codes.
  if (kind === 'ORAL') return false;
  if (kind === 'TEXT') return text !== undefined && textMatchesAccepted(text, question.acceptedAnswers ?? []);
  if (kind === 'SLIDER' && question.slider) {
    return Math.abs(selectedOption - correctAnswerCode(question)) * question.slider.step <= question.slider.tolerance + 1e-9;
  }
  if (selectedOption === correctAnswerCode(question)) return true;
  if (kind !== 'ORDERING') return false;
  // Items that read the same (the digits of 1991) look the same to a Player, so either one may take either place.
  const shown = playerOptions(question);
  if (selectedOption < 0 || selectedOption >= answerCount(question)) return false;
  return decodeSequence(selectedOption, shown.length).every((index, position) => shown[index] === question.options[position]);
}

/**
 * The share (0 to 1) of a question's points an answer earns: all of them when it is correct. With several correct answers,
 * some of them and nothing else earns their share; one wrong pick earns nothing, so ticking everything does not pay. On a
 * slider with a close range a miss earns less the further it is from the correct value: nearly everything just outside the
 * tolerance, nothing at `closeRange` and beyond.
 */
export function answerCredit(question: QuestionLike, selectedOption: number, text?: string): number {
  if (isAnswerCorrect(question, selectedOption, text)) return 1;
  if (questionKindOf(question) === 'MULTI') {
    const correct = question.correctOptionIndexes ?? [];
    const picked = decodeChoices(selectedOption);
    return picked.length > 0 && picked.every((index) => correct.includes(index)) ? picked.length / correct.length : 0;
  }
  const slider = questionKindOf(question) === 'SLIDER' ? question.slider : undefined;
  if (!slider?.closeRange || slider.closeRange <= slider.tolerance) return 0;
  const distance = Math.abs(selectedOption - correctAnswerCode(question)) * slider.step;
  return Math.max(0, (slider.closeRange - distance) / (slider.closeRange - slider.tolerance));
}

/** The correct answer as text for reveals (slider value, first accepted text, the parts of a spoken answer); null for choice kinds. */
export function correctAnswerText(question: QuestionLike): string | null {
  const kind = questionKindOf(question);
  if (kind === 'SLIDER' && question.slider) return String(question.slider.correct);
  if (kind === 'TEXT') return question.acceptedAnswers?.[0] ?? null;
  if (kind === 'ORAL') return (question.parts ?? []).map((part) => part.value).join(' · ').slice(0, CORRECT_TEXT_MAX_LENGTH) || null;
  return null;
}
