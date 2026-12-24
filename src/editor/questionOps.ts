import { ORDERING_MAX_ITEMS, baseLanguageOf, copyQuestionTranslation, localizeQuiz, newQuestion, quizLanguages, questionKindOf, sliderTrackIsValid, sliderValueAt, type Delivery, type Question, type QuestionKind, type Quiz, type QuizLanguage } from '../domain';
import { SECTION_FIELDS, issueCodesOf, type IssueSection } from '../quiz/issueSections';
import { withClipSource } from './mediaPatch';

export type NewQuestionPreset = 'CHOICE' | 'MULTI' | 'TRUE_FALSE' | 'ORDERING' | 'SLIDER' | 'TEXT' | 'ORAL' | 'IMAGE' | 'MEDIA';

/** The two answers of a true/false question are fixed texts, so they are written in the quiz's language, not the app's. */
export const TRUE_FALSE_LABELS: Record<QuizLanguage, { trueLabel: string; falseLabel: string }> = {
  en: { trueLabel: 'True', falseLabel: 'False' },
  pl: { trueLabel: 'Prawda', falseLabel: 'Fałsz' },
};

/** After the base language changed: true/false questions still reading as `from` wrote them are rewritten in `to`. */
export function relabelTrueFalse(questions: Question[], from: QuizLanguage, to: QuizLanguage): Question[] {
  const old = TRUE_FALSE_LABELS[from];
  const { trueLabel, falseLabel } = TRUE_FALSE_LABELS[to];
  return questions.map((question) => question.kind === 'TRUE_FALSE' && question.options[0] === old.trueLabel && question.options[1] === old.falseLabel
    ? { ...question, options: [trueLabel, falseLabel] } : question);
}

/** The quiz written in `language` from now on: an existing translation changes places with the base text. */
export function withBaseLanguage(quiz: Quiz, language: QuizLanguage): Quiz {
  const next = quizLanguages(quiz).includes(language) ? localizeQuiz(quiz, language) : { ...quiz, language };
  return { ...next, questions: relabelTrueFalse(next.questions, baseLanguageOf(quiz), language) };
}

export const DEFAULT_SLIDER = { min: 0, max: 100, step: 1, correct: 50, tolerance: 0 } as const;

/** The distance offered when an author turns closeness points on: a quarter of the slider, on a step and past the tolerance. */
export function defaultCloseRange(slider: NonNullable<Question['slider']>): number {
  const span = slider.max - slider.min;
  if (!sliderTrackIsValid(slider)) return span > 0 ? span / 4 : 1;
  const steps = Math.max(Math.round(span / 4 / slider.step), Math.floor(slider.tolerance / slider.step + 1e-9) + 1);
  return Math.min(span, sliderValueAt({ min: 0, max: span, step: slider.step }, steps));
}

export const TIME_PRESETS = [10, 15, 20, 30, 45, 60, 90, 120] as const;
export const POINTS_PRESETS = [0.5, 1, 1.5, 2, 3] as const;

/** Switches a question to another kind, keeping what still makes sense (answers, correct index). */
export function changeQuestionKind(question: Question, next: QuestionKind, labels: { trueLabel: string; falseLabel: string }): Question {
  const kind = questionKindOf(question);
  if (next === kind) return question;
  const { slider: _slider, acceptedAnswers: _accepted, parts: _parts, correctOptionIndexes: marked, ...rest } = next === 'CHOICE' ? question : withoutTileDrop(question);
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
  // The answer marked so far stays marked; the author adds the others.
  if (next === 'MULTI') {
    const options = kind === 'TRUE_FALSE' ? ['', '', ''] : question.options;
    return { ...rest, kind: next, options, correctOptionIndex: 0, correctOptionIndexes: kind === 'CHOICE' ? [question.correctOptionIndex] : [] };
  }
  const base = kind === 'TRUE_FALSE' ? ['', ''] : question.options;
  if (next === 'ORDERING') {
    const options = kind === 'CHOICE' || kind === 'MULTI' ? base : ['', '', ''];
    return { ...withoutBuzzer(rest), kind: next, options: options.length < 2 ? ['', ''] : options.slice(0, ORDERING_MAX_ITEMS), correctOptionIndex: 0 };
  }
  const correct = marked?.length ? Math.min(...marked) : question.correctOptionIndex;
  return { ...rest, kind: next, options: base.length < 2 ? ['', ''] : base, correctOptionIndex: Math.min(correct, Math.max(0, base.length - 1)) };
}

function withoutSingle<Q extends Question>(question: Q): Q {
  const { single: _single, ...rest } = question;
  return rest as Q;
}

/** Only tiles can disappear after a wrong answer. */
export function withoutTileDrop<Q extends Question>(question: Q): Q {
  if (!question.buzzer?.dropWrongTile) return question;
  const { dropWrongTile: _dropped, ...buzzer } = question.buzzer;
  return { ...question, buzzer };
}

function withoutBuzzer<Q extends Question>(question: Q): Q {
  if (question.delivery !== 'buzzer') return question;
  const { delivery: _delivery, buzzer: _buzzer, ...rest } = question;
  return rest as Q;
}

export function createQuestion(preset: NewQuestionPreset, labels: { trueLabel: string; falseLabel: string }): Question {
  const blank = newQuestion();
  if (preset === 'TRUE_FALSE') return changeQuestionKind(blank, 'TRUE_FALSE', labels);
  if (preset === 'MULTI') return { ...blank, kind: 'MULTI', options: ['', '', ''], correctOptionIndexes: [] };
  if (preset === 'SLIDER' || preset === 'TEXT' || preset === 'ORAL') return changeQuestionKind(blank, preset, labels);
  if (preset === 'ORDERING') return { ...blank, kind: 'ORDERING', options: ['', '', ''] };
  if (preset === 'MEDIA') return withClipSource(blank, 'url');
  return blank;
}

/** Copy of a question with a fresh id. Uploaded media stays shared by id, so the copy is placed right after the original. */
export function duplicateQuestion(question: Question): Question {
  return { ...structuredClone(question), id: crypto.randomUUID() };
}

/** The quiz with `copy` right after the question it was made from, with the same translations and the same wait for a file. */
export function withCopyAfter(quiz: Quiz, sourceId: string, copy: Question): Quiz {
  const questions = [...quiz.questions];
  questions.splice(questions.findIndex((question) => question.id === sourceId) + 1, 0, copy);
  const waiting = quiz.pendingMediaUploads?.find((item) => item.questionId === sourceId);
  return {
    ...quiz,
    questions,
    ...(quiz.translations ? { translations: copyQuestionTranslation(quiz.translations, sourceId, copy.id) } : {}),
    ...(waiting ? { pendingMediaUploads: [...quiz.pendingMediaUploads!, { ...waiting, questionId: copy.id }] } : {}),
  };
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
  const marked = question.correctOptionIndexes?.filter((item) => item !== index).map((item) => item > index ? item - 1 : item);
  return { ...question, options, correctOptionIndex: Math.min(correctOptionIndex, options.length - 1), ...(marked ? { correctOptionIndexes: marked } : {}) };
}

/** Seconds a whole quiz takes if every question runs its full time. */
export function totalSeconds(questions: readonly Question[]): number {
  return questions.reduce((sum, question) => sum + (Number.isFinite(question.timeLimit) ? question.timeLimit : 0), 0);
}

/** An answer row was just added: it is empty because nobody has had time to fill it in. */
function addedAnswerRow(before: Question, after: Question): boolean {
  const grew = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => (b?.length ?? 0) === (a?.length ?? 0) + 1;
  return grew(before.options, after.options) || grew(before.acceptedAnswers, after.acceptedAnswers) || grew(before.parts, after.parts);
}

/** Issue codes of the sections the author just edited; only those may show a validation hint right away. */
export function touchedIssueCodes(before: Question, after: Question): string[] {
  const rowAdded = addedAnswerRow(before, after);
  return (Object.keys(SECTION_FIELDS) as IssueSection[]).flatMap((section) =>
    !(section === 'answers' && rowAdded) && SECTION_FIELDS[section].some((field) => JSON.stringify(before[field as keyof Question]) !== JSON.stringify(after[field as keyof Question])) ? issueCodesOf(section) : []);
}

export const BUZZER_PENALTIES = [0, 0.25, 0.5, 1] as const;

/** Who answers the question; the buzzer settings and the quick-answer clock go away with a delivery they do not belong to. */
export function withDelivery(question: Question, delivery: Delivery): Question {
  const { delivery: _delivery, buzzer: _buzzer, single: _single, answerFromClipStart: _clock, ...rest } = question;
  const clock = question.answerFromClipStart ? { answerFromClipStart: true as const } : {};
  if (delivery === 'all') return { ...rest, ...clock };
  if (delivery === 'buzzer') return { ...rest, delivery, ...(question.buzzer ? { buzzer: question.buzzer } : {}) };
  // One picked Player still answers against the clock, so a clip can start that clock for them as well.
  return { ...rest, delivery, ...clock, ...(question.single ? { single: question.single } : {}) };
}
