// Quiz content: media validation, question and quiz-package schemas, import validation and issue codes.
import { preprocess, z } from './zod';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';
import {
  ORDERING_MAX_ITEMS,
  ORDERING_MIN_ITEMS,
  ALL_QUESTION_KINDS,
  MULTI_MIN_CORRECT,
  DELIVERIES,
  ORAL_MAX_PARTS,
  PART_LABEL_MAX_LENGTH,
  PART_VALUE_MAX_LENGTH,
  SINGLE_PICKS,
  TEXT_MAX_ACCEPTED,
  TEXT_MAX_LENGTH,
  normalizeAnswerText,
  questionKindOf,
  sliderTrackIsValid,
} from './questionTypes';
import { QUIZ_LANGUAGES, baseLanguageOf, quizTranslationsSchema } from './translations';

const DEFAULT_TIME_LIMIT_SEC = 20;
export const CUSTOM_QUIZZES_KEY = 'tapquiz_custom_quizzes_v1';
export const MAX_EMBEDDED_MEDIA_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOADED_MEDIA_BYTES = 10 * 1024 * 1024;
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS } from './quizIconCatalog';

const imageMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
const audioMimeTypes = [
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/mp4',
  'video/mp4',
  'video/webm',
];

function isHttpUrl(value: string): boolean {
  // Embedded pictures are megabytes of text; they are never an http(s) link, so do not hand them to the URL parser.
  if (/^data:/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/** How a YouTube / YouTube Music clip is presented: picture and sound, sound only (picture covered) or picture only (muted). */
export const YOUTUBE_CLIP_MODES = ['both', 'audio', 'video'] as const;

/** Which service a pasted link points at; a bare video id is plain YouTube. */
export function youtubeLinkSource(value: string): 'youtube' | 'music' | null {
  if (!normalizeYouTubeVideoId(value)) return null;
  return /(^|\/\/|^)music\.youtube\.com/i.test(value.trim()) ? 'music' : 'youtube';
}

export function normalizeYouTubeVideoId(value: string): string | null {
  const input = value.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(input)) return input;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    candidate = url.pathname === '/watch'
      ? url.searchParams.get('v')
      : /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(url.pathname)?.[1] ?? null;
  }
  return candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
}

function decodedBase64Bytes(value: string): number | null {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return Math.max(0, (value.length * 3) / 4 - padding);
}

/**
 * Validation runs on every editor keystroke, and an embedded picture is a string of hundreds of kilobytes that did not
 * change. Remember the verdict per string (JS caches a string's hash, so the lookup does not rescan it).
 */
const dataUrlVerdicts = new WeakMap<string[], Map<string, boolean>>();
const MAX_REMEMBERED_DATA_URLS = 200;

function dataUrlIsValid(value: string, allowedMimeTypes: string[]): boolean {
  let verdicts = dataUrlVerdicts.get(allowedMimeTypes);
  if (!verdicts) { verdicts = new Map(); dataUrlVerdicts.set(allowedMimeTypes, verdicts); }
  const known = verdicts.get(value);
  if (known !== undefined) return known;
  const verdict = checkDataUrl(value, allowedMimeTypes);
  if (verdicts.size >= MAX_REMEMBERED_DATA_URLS) verdicts.delete(verdicts.keys().next().value as string);
  verdicts.set(value, verdict);
  return verdict;
}

function checkDataUrl(value: string, allowedMimeTypes: string[]): boolean {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(value);
  if (!match || !allowedMimeTypes.includes(match[1])) return false;
  const size = decodedBase64Bytes(match[2]);
  return size !== null && size > 0 && size <= MAX_EMBEDDED_MEDIA_BYTES;
}

const optionalNonEmptyString = preprocess(
  (value) => value === '' ? undefined : value,
  z.optional(z.string().check(z.trim()).check(z.minLength(1))),
);

const imageUrlSchema = preprocess(
  (value) => value === '' ? '' : value,
  z.optional(z.string()).check(z.superRefine((value, context) => {
    if (value === undefined || value === '') return;
    if (isHttpUrl(value) || dataUrlIsValid(value, imageMimeTypes)) return;
    context.addIssue({ code: 'custom', message: 'Image must be an HTTP(S) URL or an image Data URL up to 2 MiB.' });
  })),
);

export const IMAGE_ALT_MAX_LENGTH = 200;
/** Where the subject sits in the picture (0..1 from the top-left corner): zoom keys and cropped thumbnails aim there. */
const imageFocusSchema = z.object({ x: z.number().check(z.gte(0)).check(z.lte(1)), y: z.number().check(z.gte(0)).check(z.lte(1)) });

const audioUrlSchema = optionalNonEmptyString.check(z.superRefine((value, context) => {
  if (value === undefined) return;
  if (isHttpUrl(value) || dataUrlIsValid(value, audioMimeTypes)) return;
  context.addIssue({ code: 'custom', message: 'Audio must be an HTTP(S) URL or a supported audio/video Data URL up to 2 MiB.' });
}));

const sliderSchema = z.object({
  min: z.number(),
  max: z.number(),
  step: z.number().check(z.positive()),
  correct: z.number(),
  tolerance: z._default(z.number().check(z.gte(0)), 0),
  closeRange: z.optional(z.number().check(z.positive())),
});

/** One thing the Host judges in a spoken answer (an artist, a title). The value is for the Host only. */
const answerPartSchema = z.object({
  id: z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(30)),
  label: z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(PART_LABEL_MAX_LENGTH)),
  /** What a correct answer for this part is; never sent to Players. */
  value: z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(PART_VALUE_MAX_LENGTH)),
  /** Whether Players are told this part before it is guessed: not at all, as a hint, or in full. */
  weight: z.optional(z.number().check(z.gte(0.01)).check(z.lte(100))),
});

const buzzerSettingsSchema = z.object({
  /** Seconds the Player who buzzed in has to answer; the end is signalled, not enforced. */
  answerSec: z.optional(z.int().check(z.gte(1)).check(z.lte(120))),
  /** After a wrong answer the clip starts again from its start (default) or continues from where it stopped. */
  afterWrong: z.optional(z.enum(['restart', 'resume'])),
  /** Share of the question's points taken for a wrong answer (0 = none). */
  wrongPenalty: z.optional(z.number().check(z.gte(0)).check(z.lte(1))),
  /** Choice questions: the wrong tile disappears for the others. */
  dropWrongTile: z.optional(z.boolean()),
  /** Before the clip plays, Players bid how few seconds of it they need; the lowest bid wins the floor, at a higher multiplier. */
  bid: z.optional(z.boolean()),
});

export const questionSchema = z.object({
  id: z.string().check(z.trim()).check(z.minLength(1, 'Every question needs an id.')),
  text: z.string().check(z.trim()).check(z.minLength(3, 'Question text must contain at least 3 characters.')).check(z.maxLength(300)),
  kind: z.optional(z.enum(ALL_QUESTION_KINDS)),
  imageUrl: imageUrlSchema,
  // Spaces alone describe nothing: left out, not a mistake no field could be blamed for.
  imageAlt: preprocess((value) => typeof value === 'string' && value.trim() === '' ? undefined : value, z.optional(z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(IMAGE_ALT_MAX_LENGTH)))),
  imageFocus: z.optional(imageFocusSchema),
  imageZoom: z.optional(z.number().check(z.gte(1)).check(z.lte(6))),
  /** Answer summary: a zoomed-in picture zooms out to the whole frame (the default, left out); `false` keeps it framed. */
  imageRevealZoomOut: z.optional(z.boolean()),
  /** The media opens in cinema mode on the Host and in Practice; left out, only a film does (see `startsInCinema`). */
  autoCinema: z.optional(z.boolean()),
  audioSourceType: z.optional(z.enum(['url', 'youtube', 'soundcloud', 'base64', 'upload'])),
  audioUrl: audioUrlSchema,
  youtubeVideoId: z.optional(z.pipe(
    optionalNonEmptyString,
    z.transform((value) => value === undefined ? undefined : normalizeYouTubeVideoId(value) ?? value),
  )),
  youtubeMode: z.optional(z.enum(YOUTUBE_CLIP_MODES)),
  /** Quick-guess mode ("name that tune"): the answer clock starts with the clip and answers count while it plays. */
  answerFromClipStart: z.optional(z.boolean()),
  uploadedMediaId: optionalNonEmptyString,
  uploadedMediaName: optionalNonEmptyString,
  uploadedMediaMimeType: optionalNonEmptyString,
  audioStartSec: z._default(z.number().check(z.nonnegative()), 0),
  audioEndSec: z.optional(z.number().check(z.nonnegative())),
  audioDurationSec: z.optional(z.number().check(z.positive())),
  options: z.array(z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(150))).check(z.maxLength(4)),
  correctOptionIndex: z.int().check(z.gte(0)),
  /** MULTI: every correct option. */
  correctOptionIndexes: z.optional(z.array(z.int().check(z.gte(0))).check(z.maxLength(4))),
  slider: z.optional(sliderSchema),
  acceptedAnswers: z.optional(z.array(z.string().check(z.trim()).check(z.minLength(1)).check(z.maxLength(TEXT_MAX_LENGTH))).check(z.maxLength(TEXT_MAX_ACCEPTED))),
  timeLimit: z._default(z.int().check(z.gte(5)).check(z.lte(120)), DEFAULT_TIME_LIMIT_SEC),
  pointsWeight: z._default(z.number().check(z.gte(0.01)).check(z.lte(100)), 1),
  /** Who answers: everybody (the default, left out), the first to buzz in, or one picked Player. */
  delivery: z.optional(z.enum(DELIVERIES)),
  buzzer: z.optional(buzzerSettingsSchema),
  single: z.optional(z.object({ pick: z.enum(SINGLE_PICKS) })),
  /** Spoken-answer questions: what the Host judges. */
  parts: z.optional(z.array(answerPartSchema).check(z.maxLength(ORAL_MAX_PARTS))),
}).check(z.superRefine((question, context) => {
  const kind = questionKindOf(question);
  const answerless = kind === 'SLIDER' || kind === 'TEXT' || kind === 'ORAL';
  if (kind === 'ORAL' && question.delivery !== 'buzzer') {
    context.addIssue({ code: 'custom', path: ['delivery'], params: { code: 'oralNeedsBuzzer' }, message: 'A spoken answer needs a Player who buzzes in.' });
  }
  if (question.buzzer && question.delivery !== 'buzzer') {
    context.addIssue({ code: 'custom', path: ['buzzer'], params: { code: 'buzzerSettings' }, message: 'Buzzer settings need the buzzer delivery.' });
  }
  if (question.single && question.delivery !== 'single') {
    context.addIssue({ code: 'custom', path: ['single'], params: { code: 'singleSettings' }, message: 'Pick settings need the single delivery.' });
  }
  if (question.delivery === 'buzzer' && (kind === 'ORDERING' || kind === 'SLIDER')) {
    context.addIssue({ code: 'custom', path: ['delivery'], params: { code: 'buzzerKind' }, message: 'Ordering and slider questions cannot use the buzzer.' });
  }
  if (question.buzzer?.bid) {
    if (question.delivery !== 'buzzer') context.addIssue({ code: 'custom', path: ['buzzer', 'bid'], params: { code: 'bidNeedsBuzzer' }, message: 'Bidding needs the buzzer delivery.' });
    if (!question.audioSourceType || (question.audioEndSec === undefined && question.audioDurationSec === undefined)) {
      context.addIssue({ code: 'custom', path: ['buzzer', 'bid'], params: { code: 'bidNeedsClip' }, message: 'Bidding needs a clip with a set end or length.' });
    }
  }
  if (question.buzzer?.dropWrongTile && kind !== 'CHOICE') {
    context.addIssue({ code: 'custom', path: ['buzzer'], params: { code: 'dropTileKind' }, message: 'Only multiple-choice questions can drop a wrong tile.' });
  }
  if (question.parts && kind !== 'ORAL') {
    context.addIssue({ code: 'custom', path: ['parts'], params: { code: 'partsKind' }, message: 'Only spoken-answer questions have parts to judge.' });
  }
  if (answerless && question.options.length !== 0) {
    context.addIssue({ code: 'custom', path: ['options'], params: { code: 'noOptions' }, message: 'Slider, text and spoken-answer questions have no answer options.' });
  }
  if (!answerless && question.options.length < 2) {
    context.addIssue({ code: 'custom', path: ['options'], params: { code: 'answerCount' }, message: 'Use between 2 and 4 answers.' });
  }
  if (kind === 'TRUE_FALSE' && question.options.length !== 2) {
    context.addIssue({ code: 'custom', path: ['options'], params: { code: 'trueFalseCount' }, message: 'True/false questions need exactly two answers.' });
  }
  if (kind === 'ORDERING' &&
    (question.options.length < ORDERING_MIN_ITEMS || question.options.length > ORDERING_MAX_ITEMS)) {
    context.addIssue({ code: 'custom', path: ['options'], params: { code: 'orderingCount' }, message: 'Ordering questions need 2 to 4 items.' });
  }
  if ((kind === 'MULTI' || kind === 'ORDERING' || answerless) && question.correctOptionIndex !== 0) {
    context.addIssue({
      code: 'custom',
      path: ['correctOptionIndex'],
      params: { code: 'correctIndexZero' }, message: 'Multi-answer, ordering, slider, text and spoken-answer questions keep correctOptionIndex at 0.',
    });
  }
  if (!answerless && question.correctOptionIndex >= question.options.length) {
    context.addIssue({
      code: 'custom',
      path: ['correctOptionIndex'],
      params: { code: 'correctAnswer' }, message: 'Choose a correct answer from the available options.',
    });
  }
  if (kind === 'MULTI') {
    const marked = question.correctOptionIndexes ?? [];
    if (marked.length < MULTI_MIN_CORRECT || new Set(marked).size !== marked.length || marked.some((index) => index >= question.options.length)) {
      context.addIssue({ code: 'custom', path: ['correctOptionIndexes'], params: { code: 'multiCorrect' }, message: 'Mark at least two correct answers.' });
    }
  } else if (question.correctOptionIndexes) {
    context.addIssue({ code: 'custom', path: ['correctOptionIndexes'], params: { code: 'strayField' }, message: 'Only multi-answer questions have several correct answers.' });
  }
  if (kind === 'SLIDER') {
    const { slider } = question;
    if (!slider || !sliderTrackIsValid(slider)) {
      context.addIssue({ code: 'custom', path: ['slider'], params: { code: 'slider' }, message: 'Slider needs min < max and a step that divides the range into at most 1000 steps.' });
    } else if (slider.correct < slider.min || slider.correct > slider.max ||
      Math.abs((slider.correct - slider.min) / slider.step - Math.round((slider.correct - slider.min) / slider.step)) > 1e-9) {
      context.addIssue({ code: 'custom', path: ['slider', 'correct'], params: { code: 'sliderCorrect' }, message: 'The correct value must lie on the slider.' });
    } else if (slider.tolerance > slider.max - slider.min) {
      context.addIssue({ code: 'custom', path: ['slider', 'tolerance'], params: { code: 'sliderTolerance' }, message: 'Tolerance is wider than the slider.' });
    } else if (slider.closeRange !== undefined && (slider.closeRange <= slider.tolerance || slider.closeRange > slider.max - slider.min + 1e-9)) {
      context.addIssue({ code: 'custom', path: ['slider', 'closeRange'], params: { code: 'sliderCloseRange' }, message: 'The distance for closeness points must be larger than the tolerance and no wider than the slider.' });
    }
  } else if (question.slider) {
    context.addIssue({ code: 'custom', path: ['slider'], params: { code: 'strayField' }, message: 'Only slider questions have a slider.' });
  }
  if (kind === 'TEXT') {
    const accepted = question.acceptedAnswers ?? [];
    if (accepted.length === 0 || accepted.some((answer) => normalizeAnswerText(answer) === '')) {
      context.addIssue({ code: 'custom', path: ['acceptedAnswers'], params: { code: 'acceptedAnswers' }, message: 'Add at least one accepted answer.' });
    }
  } else if (question.acceptedAnswers) {
    context.addIssue({ code: 'custom', path: ['acceptedAnswers'], params: { code: 'strayField' }, message: 'Only text questions have accepted answers.' });
  }
  if (question.audioEndSec !== undefined && question.audioDurationSec !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['audioDurationSec'],
      params: { code: 'audioBoth' }, message: 'Set either audioEndSec or audioDurationSec, not both.',
    });
  }
  if (question.audioEndSec !== undefined && question.audioStartSec >= question.audioEndSec) {
    context.addIssue({
      code: 'custom',
      path: ['audioEndSec'],
      params: { code: 'audioEnd' }, message: 'Audio must end after its start time.',
    });
  }
  if (question.audioSourceType === 'url' && (!question.audioUrl || !isHttpUrl(question.audioUrl))) {
    context.addIssue({ code: 'custom', path: ['audioUrl'], params: { code: 'audioUrl' }, message: 'Add an HTTP(S) audio/video URL.' });
  }
  if (question.audioSourceType === 'soundcloud' && !/^https:\/\/(api\.)?soundcloud\.com\/./i.test(question.audioUrl ?? '')) {
    context.addIssue({ code: 'custom', path: ['audioUrl'], params: { code: 'audioUrl' }, message: 'Add the link of a SoundCloud track.' });
  }
  if (question.audioSourceType === 'base64' &&
    (!question.audioUrl || !dataUrlIsValid(question.audioUrl, audioMimeTypes))) {
    context.addIssue({ code: 'custom', path: ['audioUrl'], params: { code: 'audioBase64' }, message: 'Add a supported Base64 audio/video Data URL up to 2 MiB.' });
  }
  if (question.audioSourceType === 'youtube' &&
    (!question.youtubeVideoId || !YOUTUBE_VIDEO_ID_PATTERN.test(question.youtubeVideoId))) {
    context.addIssue({
      code: 'custom',
      path: ['youtubeVideoId'],
      params: { code: 'youtube' }, message: 'Add a valid 11-character YouTube video id or URL.',
    });
  }
}));

export const quizPackageSchema = z.object({
  title: z.string().check(z.trim()).check(z.minLength(1, 'Give your quiz a title.')),
  description: z._default(z.string().check(z.trim()), ''),
  icon: z.optional(z.enum(QUIZ_ICON_IDS)),
  color: z.optional(z.enum(QUIZ_COLOR_IDS)),
  language: z.optional(z.enum(QUIZ_LANGUAGES)),
  /** The set of Room rules the author recommends for this quiz; the Host can change it. */
  suggestedRules: z.optional(z.enum(ROOM_PRESET_IDS)),
  translations: z.optional(quizTranslationsSchema),
  questions: z.array(questionSchema).check(z.minLength(1, 'Add at least one question.')),
}).check(z.superRefine((quiz, context) => {
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  for (const [language, translation] of Object.entries(quiz.translations ?? {})) {
    if (language === baseLanguageOf(quiz)) {
      context.addIssue({ code: 'custom', path: ['translations', language], params: { code: 'translationBase' }, message: 'A translation cannot use the quiz base language.' });
      continue;
    }
    for (const [id, entry] of Object.entries(translation.questions)) {
      const question = byId.get(id);
      const path = ['translations', language, 'questions', id];
      if (!question) {
        context.addIssue({ code: 'custom', path, params: { code: 'translationQuestion' }, message: 'Translation refers to a question that does not exist.' });
      } else if (entry.options.length !== 0 && entry.options.length !== question.options.length) {
        context.addIssue({ code: 'custom', path: [...path, 'options'], params: { code: 'translationOptions' }, message: 'A translation needs the same number of answers as the question.' });
      } else if (entry.acceptedAnswers?.some(Boolean) && questionKindOf(question) !== 'TEXT') {
        // An empty list says nothing: the documented shape of a translation shows it on every question.
        context.addIssue({ code: 'custom', path: [...path, 'acceptedAnswers'], params: { code: 'translationAccepted' }, message: 'Only text questions have accepted answers.' });
      }
    }
  }
}));
const pendingMediaUploadSchema = z.object({
  questionId: z.string().check(z.minLength(1)),
  questionIndex: z.int().check(z.nonnegative()),
  expectedName: z.string().check(z.minLength(1)),
});

export type Question = z.infer<typeof questionSchema>;
export type AnswerPart = z.infer<typeof answerPartSchema>;
export type QuizPackage = z.infer<typeof quizPackageSchema>;
export type QuizIconId = typeof QUIZ_ICON_IDS[number];
export type QuizColorId = typeof QUIZ_COLOR_IDS[number];
export type Quiz = QuizPackage & {
  id: string;
  createdAt?: number;
  updatedAt?: number;
  pendingMediaUploads?: PendingMediaUpload[];
};
export type PendingMediaUpload = {
  questionId: string;
  questionIndex: number;
  expectedName: string;
};
export type StoredQuizEntry = {
  storageId: string;
  createdAt: number;
  updatedAt: number;
  pendingMediaUploads?: PendingMediaUpload[];
  quiz: QuizPackage;
};


/**
 * Files written by hand or by a model often leave out question ids, which the app needs as keys.
 * Questions with a missing or blank id get a fresh one; everything else is left for validation to judge.
 */
export function withQuestionIds(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('questions' in value) || !Array.isArray(value.questions)) return value;
  // Translations are looked up by id in plain objects, where "__proto__" or "constructor" would find what every object has.
  const needsId = (question: unknown) => !!question && typeof question === 'object' && !Array.isArray(question) &&
    !(typeof (question as { id?: unknown }).id === 'string' && (question as { id: string }).id.trim() && !((question as { id: string }).id in Object.prototype));
  if (!value.questions.some(needsId)) return value;
  const renamed = new Map<string, string>();
  const questions = value.questions.map((question: unknown) => {
    if (!needsId(question)) return question;
    const id = crypto.randomUUID();
    const from = (question as { id?: unknown }).id;
    if (typeof from === 'string' && from.trim()) renamed.set(from, id);
    return { ...(question as object), id };
  });
  if (!renamed.size || !('translations' in value) || !value.translations || typeof value.translations !== 'object') return { ...value, questions };
  const translations = Object.fromEntries(Object.entries(value.translations).map(([language, entry]) => [language,
    entry && typeof entry === 'object' && 'questions' in entry && entry.questions && typeof entry.questions === 'object'
      ? { ...entry, questions: Object.fromEntries(Object.entries(entry.questions).map(([id, text]) => [renamed.get(id) ?? id, text])) }
      : entry]));
  return { ...value, questions, translations };
}

/** Judged parts are told apart, and translated, by id: a repeated one gets its own. Returns the same list when none repeats. */
function withUniqueIds(parts: AnswerPart[]): AnswerPart[] {
  if (new Set(parts.map((part) => part.id)).size === parts.length) return parts;
  const seen = new Set<string>();
  return parts.map((part) => {
    const id = seen.has(part.id) ? crypto.randomUUID().slice(0, 8) : part.id;
    seen.add(id);
    return { ...part, id };
  });
}

export function validateQuiz(input: unknown): { quiz?: Quiz; error?: string } {
  const value = withQuestionIds(input);
  const parsed = quizPackageSchema.safeParse(value);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'This quiz is not valid.' };
  }
  const seenQuestionIds = new Set<string>();
  const questions = parsed.data.questions.map((question) => {
    const id = seenQuestionIds.has(question.id) ? crypto.randomUUID() : question.id;
    seenQuestionIds.add(id);
    const parts = question.parts && withUniqueIds(question.parts);
    return id === question.id && parts === question.parts ? question : { ...question, id, ...(parts ? { parts } : {}) };
  });
  const suppliedId = value && typeof value === 'object' && 'id' in value && typeof value.id === 'string'
    ? value.id
    : '';
  const pendingMedia = value && typeof value === 'object' && 'pendingMediaUploads' in value
    ? z.array(pendingMediaUploadSchema).safeParse(value.pendingMediaUploads)
    : null;
  return {
    quiz: {
      ...parsed.data,
      questions,
      id: suppliedId.trim() || crypto.randomUUID(),
      ...(value && typeof value === 'object' && 'createdAt' in value &&
        typeof value.createdAt === 'number' ? { createdAt: value.createdAt } : {}),
      ...(value && typeof value === 'object' && 'updatedAt' in value &&
        typeof value.updatedAt === 'number' ? { updatedAt: value.updatedAt } : {}),
      ...(pendingMedia?.success && pendingMedia.data.length ? { pendingMediaUploads: pendingMedia.data } : {}),
    },
  };
}

export interface QuizIssue { questionIndex?: number; code: QuizIssueCode }

export type QuizIssueCode =
  | 'title' | 'questionsMin' | 'questionText' | 'imageUrl' | 'answerCount' | 'answerText'
  | 'correctAnswer' | 'multiCorrect' | 'timeLimit' | 'pointsWeight' | 'pointsWeightType' | 'audioUrl' | 'audioBase64' | 'audioStart'
  | 'audioEnd' | 'audioBoth' | 'youtube' | 'slider' | 'sliderCorrect' | 'sliderTolerance' | 'sliderCloseRange' | 'acceptedAnswers'
  | 'trueFalseCount' | 'orderingCount' | 'noOptions' | 'correctIndexZero' | 'strayField'
  | 'oralNeedsBuzzer' | 'buzzerKind' | 'buzzerSettings' | 'singleSettings' | 'bidNeedsBuzzer' | 'bidNeedsClip'
  | 'dropTileKind' | 'partsKind' | 'answerParts'
  | 'translationBase' | 'translationQuestion' | 'translationOptions' | 'translationAccepted' | 'other';

/** What zod reports for one problem; custom issues carry their `QuizIssueCode` in `params.code`. */
export interface RawIssue { path: ReadonlyArray<PropertyKey>; code?: string; params?: unknown }

/**
 * The one place that turns a schema problem into a code the editor, the import report and the AI
 * report all share. Rules written in the schema name their own code; the rest come from the
 * field a plain zod check (length, range, type) failed on.
 */
export function issueCodeFor(issue: RawIssue): QuizIssueCode {
  const named = (issue.params as { code?: unknown } | undefined)?.code;
  if (typeof named === 'string') return named as QuizIssueCode;
  const [root, , field, sub] = issue.path;
  if (root === 'title') return 'title';
  if (root !== 'questions') return 'other';
  if (issue.path.length <= 2) return 'questionsMin';
  switch (field) {
    case 'text': return 'questionText';
    case 'imageUrl': return 'imageUrl';
    case 'options': return sub !== undefined ? 'answerText' : 'answerCount';
    case 'correctOptionIndex': return 'correctAnswer';
    case 'correctOptionIndexes': return 'multiCorrect';
    case 'slider': return sub === 'correct' ? 'sliderCorrect' : sub === 'tolerance' ? 'sliderTolerance' : sub === 'closeRange' ? 'sliderCloseRange' : 'slider';
    case 'acceptedAnswers': return 'acceptedAnswers';
    case 'parts': return 'answerParts';
    case 'timeLimit': return 'timeLimit';
    case 'pointsWeight': return issue.code === 'invalid_type' ? 'pointsWeightType' : 'pointsWeight';
    case 'audioUrl': return 'audioUrl';
    case 'audioStartSec': return 'audioStart';
    case 'audioEndSec': case 'audioDurationSec': return 'audioEnd';
    case 'youtubeVideoId': return 'youtube';
    default: return 'other';
  }
}

export function collectQuizIssues(input: unknown): QuizIssue[] {
  const parsed = quizPackageSchema.safeParse(withQuestionIds(input));
  if (parsed.success) return [];
  const seen = new Set<string>();
  const issues: QuizIssue[] = [];
  for (const issue of parsed.error.issues) {
    const [root, index] = issue.path;
    const questionIndex = root === 'questions' && typeof index === 'number' ? index : undefined;
    const code = issueCodeFor(issue);
    const key = `${questionIndex ?? '-'}:${code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ ...(questionIndex !== undefined ? { questionIndex } : {}), code });
  }
  return issues;
}

/**
 * Pending uploads that still apply to the quiz as it is now: the question must still exist and
 * still wait for an uploaded file. Indexes follow the question's current position, so reordering
 * or deleting questions in the editor never points a pending upload at the wrong question.
 */
export function resolvePendingUploads(quiz: Pick<Quiz, 'questions' | 'pendingMediaUploads'>): PendingMediaUpload[] {
  return (quiz.pendingMediaUploads ?? []).flatMap((item) => {
    const questionIndex = quiz.questions.findIndex((question) => question.id === item.questionId);
    const question = quiz.questions[questionIndex];
    if (!question || question.audioSourceType !== 'upload' || question.uploadedMediaId) return [];
    return [{ ...item, questionIndex }];
  });
}

export function uploadedMediaIdsOf(quiz: Pick<Quiz, 'questions'>): string[] {
  return quiz.questions.flatMap((question) => question.uploadedMediaId ? [question.uploadedMediaId] : []);
}

export function toQuizPackage(quiz: Quiz): QuizPackage {
  const { title, description, questions, icon, color, language, translations, suggestedRules } = quiz;
  return {
    title, description, questions, language: language ?? 'en',
    ...(translations && Object.keys(translations).length ? { translations } : {}),
    ...(icon ? { icon } : {}), ...(color ? { color } : {}), ...(suggestedRules ? { suggestedRules } : {}),
  };
}

export function newQuestion(): Question {
  return {
    id: crypto.randomUUID(),
    text: '',
    kind: 'CHOICE',
    options: ['', ''],
    correctOptionIndex: 0,
    timeLimit: DEFAULT_TIME_LIMIT_SEC,
    pointsWeight: 1,
    audioStartSec: 0,
  };
}

