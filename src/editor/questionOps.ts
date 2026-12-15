import { ORDERING_MAX_ITEMS, newQuestion, questionKindOf, type Delivery, type Question, type QuestionKind } from '../domain';

export type NewQuestionPreset = 'CHOICE' | 'TRUE_FALSE' | 'ORDERING' | 'SLIDER' | 'TEXT' | 'ORAL' | 'IMAGE' | 'MEDIA';

export const DEFAULT_SLIDER = { min: 0, max: 100, step: 1, correct: 50, tolerance: 0 } as const;

export const TIME_PRESETS = [10, 15, 20, 30, 45, 60, 90, 120] as const;
export const POINTS_PRESETS = [0.5, 1, 1.5, 2, 3] as const;

/** Switches a question to another kind, keeping what still makes sense (answers, correct index). */
export function changeQuestionKind(question: Question, next: QuestionKind, labels: { trueLabel: string; falseLabel: string }): Question {
  const kind = questionKindOf(question);
  if (next === kind) return question;
  const { slider: _slider, acceptedAnswers: _accepted, parts: _parts, ...rest } = question;
  // Spoken answers are judged by the Host: nobody can answer them without buzzing in, and the judged parts stay with the question.
  if (next === 'ORAL') return { ...withoutSingle(rest), kind: next, options: [], correctOptionIndex: 0, delivery: 'buzzer', parts: question.parts ?? [] };
  // Slider and ordering answers cannot be given by one Player holding the floor.
  if (next === 'SLIDER') return { ...withoutBuzzer(rest), kind: next, options: [], correctOptionIndex: 0, slider: { ...DEFAULT_SLIDER } };
  if (next === 'TEXT') return { ...rest, kind: next, options: [], correctOptionIndex: 0, acceptedAnswers: [''] };
  if (kind === 'SLIDER' || kind === 'TEXT' || kind === 'ORAL') {
    const options = next === 'TRUE_FALSE' ? [labels.trueLabel, labels.falseLabel] : next === 'ORDERING' ? ['', '', ''] : ['', ''];
    return { ...(next === 'ORDERING' ? withoutBuzzer(rest) : rest), kind: next, options, correctOptionIndex: 0 };
  }
  if (next === 'TRUE_FALSE') {
    return { ...rest, kind: next, options: [labels.trueLabel, labels.falseLabel], correctOptionIndex: 0 };
  }
  const base = kind === 'TRUE_FALSE' ? ['', ''] : question.options;
  if (next === 'ORDERING') {
    const options = kind === 'CHOICE' ? base : ['', '', ''];
    return { ...withoutBuzzer(rest), kind: next, options: options.length < 2 ? ['', ''] : options.slice(0, ORDERING_MAX_ITEMS), correctOptionIndex: 0 };
  }
  return { ...rest, kind: next, options: base.length < 2 ? ['', ''] : base, correctOptionIndex: Math.min(question.correctOptionIndex, Math.max(0, base.length - 1)) };
}

function withoutSingle<Q extends Question>(question: Q): Q {
  const { single: _single, ...rest } = question;
  return rest as Q;
}

function withoutBuzzer<Q extends Question>(question: Q): Q {
  if (question.delivery !== 'buzzer') return question;
  const { delivery: _delivery, buzzer: _buzzer, ...rest } = question;
  return rest as Q;
}

export type SavedAnswers = { options: string[]; correctOptionIndex: number };

/** Answers worth keeping when the author switches to a kind without options (slider, short answer) and back. */
export function savedAnswersOf(question: Question): SavedAnswers | undefined {
  const kind = questionKindOf(question);
  if (kind === 'SLIDER' || kind === 'TEXT' || kind === 'ORAL' || kind === 'TRUE_FALSE' || !question.options.some((option) => option.trim())) return undefined;
  return { options: [...question.options], correctOptionIndex: question.correctOptionIndex };
}

/** Puts previously written answers back after a switch from slider / short answer to choice or ordering. */
export function withSavedAnswers(question: Question, saved: SavedAnswers | undefined): Question {
  const kind = questionKindOf(question);
  if (!saved || (kind !== 'CHOICE' && kind !== 'ORDERING')) return question;
  const max = kind === 'ORDERING' ? ORDERING_MAX_ITEMS : 4;
  const options = saved.options.slice(0, max);
  if (options.length < 2) return question;
  return { ...question, options, correctOptionIndex: kind === 'ORDERING' ? 0 : Math.min(saved.correctOptionIndex, options.length - 1) };
}

export function createQuestion(preset: NewQuestionPreset, labels: { trueLabel: string; falseLabel: string }): Question {
  const blank = newQuestion();
  if (preset === 'TRUE_FALSE') return changeQuestionKind(blank, 'TRUE_FALSE', labels);
  if (preset === 'SLIDER' || preset === 'TEXT' || preset === 'ORAL') return changeQuestionKind(blank, preset, labels);
  if (preset === 'ORDERING') return { ...blank, kind: 'ORDERING', options: ['', '', ''] };
  if (preset === 'MEDIA') return { ...blank, audioSourceType: 'url' };
  return blank;
}

/** Copy of a question with a fresh id. Uploaded media stays shared by id, so the copy is placed right after the original. */
export function duplicateQuestion(question: Question): Question {
  return { ...structuredClone(question), id: crypto.randomUUID() };
}

export function moveInList<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Old index of every remaining option after removing option `index`. */
export function orderAfterRemoval(length: number, index: number): number[] {
  return Array.from({ length }, (_, i) => i).filter((i) => i !== index);
}

export function removeOption(question: Question, index: number): Question {
  const options = question.options.filter((_, i) => i !== index);
  const correct = question.correctOptionIndex;
  const correctOptionIndex = correct === index ? 0 : correct > index ? correct - 1 : correct;
  return { ...question, options, correctOptionIndex: Math.min(correctOptionIndex, options.length - 1) };
}

/** Seconds a whole quiz takes if every question runs its full time. */
export function totalSeconds(questions: readonly Question[]): number {
  return questions.reduce((sum, question) => sum + (Number.isFinite(question.timeLimit) ? question.timeLimit : 0), 0);
}

const FIELD_GROUPS: ReadonlyArray<{ fields: ReadonlyArray<keyof Question>; codes: readonly string[] }> = [
  { fields: ['text'], codes: ['questionText', 'other'] },
  { fields: ['slider'], codes: ['slider', 'sliderCorrect', 'sliderTolerance'] },
  { fields: ['acceptedAnswers'], codes: ['acceptedAnswers'] },
  { fields: ['options', 'correctOptionIndex', 'kind'], codes: ['answerCount', 'answerText', 'correctAnswer', 'trueFalseCount', 'orderingCount', 'noOptions', 'correctIndexZero', 'strayField'] },
  { fields: ['timeLimit', 'pointsWeight'], codes: ['timeLimit', 'pointsWeight'] },
  { fields: ['imageUrl', 'imageAlt', 'imageFocus', 'imageZoom'], codes: ['imageUrl'] },
  { fields: ['audioSourceType', 'audioUrl', 'youtubeVideoId', 'youtubeMode', 'answerFromClipStart', 'uploadedMediaId', 'audioStartSec', 'audioEndSec', 'audioDurationSec'], codes: ['audioUrl', 'audioBase64', 'audioStart', 'audioEnd', 'audioBoth', 'youtube'] },
];

/** Issue codes of the fields the author just edited; only those may show a validation hint right away. */
export function touchedIssueCodes(before: Question, after: Question): string[] {
  return FIELD_GROUPS.flatMap((group) =>
    group.fields.some((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field])) ? group.codes : []);
}

export const BUZZER_PENALTIES = [0, 0.25, 0.5, 1] as const;

/** Who answers the question; the buzzer settings and the quick-answer clock go away with a delivery they do not belong to. */
export function withDelivery(question: Question, delivery: Delivery): Question {
  const { delivery: _delivery, buzzer: _buzzer, single: _single, answerFromClipStart: _clock, ...rest } = question;
  if (delivery === 'all') return { ...rest, ...(question.answerFromClipStart ? { answerFromClipStart: true } : {}) };
  if (delivery === 'buzzer') return { ...rest, delivery, ...(question.buzzer ? { buzzer: question.buzzer } : {}) };
  return { ...rest, delivery, ...(question.single ? { single: question.single } : {}) };
}
