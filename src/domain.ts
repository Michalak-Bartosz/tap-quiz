import { z } from './zod';
import { ROOM_PRESET_IDS } from './rulePresetIds';
import {
  ORDERING_MAX_ITEMS,
  ORDERING_MIN_ITEMS,
  ALL_QUESTION_KINDS,
  ANSWER_PART_VISIBILITIES,
  DELIVERIES,
  ORAL_MAX_PARTS,
  PART_LABEL_MAX_LENGTH,
  PART_VALUE_MAX_LENGTH,
  SINGLE_PICKS,
  TEXT_MAX_ACCEPTED,
  TEXT_MAX_LENGTH,
  answerCount,
  normalizeAnswerText,
  questionKindOf,
  type PublicSliderConfig,
  sliderTrackIsValid,
} from './questionTypes';


export * from './questionTypes';
export * from './scoring';
import { QUIZ_LANGUAGES, baseLanguageOf, quizTranslationsSchema, type QuizLanguage } from './translations';
export * from './translations';
export { demoQuiz, demoQuizTwo } from './demoQuizDefinitions';

const DEFAULT_TIME_LIMIT_SEC = 20;
export const CUSTOM_QUIZZES_KEY = 'tapquiz_custom_quizzes_v1';
export const MAX_EMBEDDED_MEDIA_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOADED_MEDIA_BYTES = 10 * 1024 * 1024;
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS } from './quizIconCatalog';
import { roomOptionsSchema, type RoomOptions } from './roomOptions';
export { QUIZ_COLOR_IDS, QUIZ_ICON_IDS };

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

const optionalNonEmptyString = z.preprocess(
  (value) => value === '' ? undefined : value,
  z.string().trim().min(1).optional(),
);

const imageUrlSchema = z.preprocess(
  (value) => value === '' ? '' : value,
  z.string().optional().superRefine((value, context) => {
    if (value === undefined || value === '') return;
    if (isHttpUrl(value) || dataUrlIsValid(value, imageMimeTypes)) return;
    context.addIssue({ code: 'custom', message: 'Image must be an HTTP(S) URL or an image Data URL up to 2 MiB.' });
  }),
);

export const IMAGE_ALT_MAX_LENGTH = 200;
/** Where the subject sits in the picture (0..1 from the top-left corner): zoom keys and cropped thumbnails aim there. */
const imageFocusSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

const audioUrlSchema = optionalNonEmptyString.superRefine((value, context) => {
  if (value === undefined) return;
  if (isHttpUrl(value) || dataUrlIsValid(value, audioMimeTypes)) return;
  context.addIssue({ code: 'custom', message: 'Audio must be an HTTP(S) URL or a supported audio/video Data URL up to 2 MiB.' });
});

const sliderSchema = z.object({
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().finite().positive(),
  correct: z.number().finite(),
  tolerance: z.number().finite().min(0).default(0),
});

/** One thing the Host judges in a spoken answer (an artist, a title). The value is for the Host only. */
const answerPartSchema = z.object({
  id: z.string().trim().min(1).max(30),
  label: z.string().trim().min(1).max(PART_LABEL_MAX_LENGTH),
  /** What a correct answer for this part is; never sent to Players. */
  value: z.string().trim().min(1).max(PART_VALUE_MAX_LENGTH),
  /** Whether Players are told this part before it is guessed: not at all, as a hint, or in full. */
  visibility: z.enum(ANSWER_PART_VISIBILITIES).default('hidden'),
  weight: z.number().min(0.01).max(100).optional(),
});

const buzzerSettingsSchema = z.object({
  /** Seconds the Player who buzzed in has to answer; the end is signalled, not enforced. */
  answerSec: z.number().int().min(1).max(120).optional(),
  /** After a wrong answer the clip starts again from its start (default) or continues from where it stopped. */
  afterWrong: z.enum(['restart', 'resume']).optional(),
  /** Share of the question's points taken for a wrong answer (0 = none). */
  wrongPenalty: z.number().min(0).max(1).optional(),
  /** Choice questions: the wrong tile disappears for the others. */
  dropWrongTile: z.boolean().optional(),
  /** Before the clip plays, Players bid how few seconds of it they need; the lowest bid wins the floor, at a higher multiplier. */
  bid: z.boolean().optional(),
});

export const questionSchema = z.object({
  id: z.string().trim().min(1, 'Every question needs an id.'),
  text: z.string().trim().min(3, 'Question text must contain at least 3 characters.').max(300),
  kind: z.enum(ALL_QUESTION_KINDS).optional(),
  imageUrl: imageUrlSchema,
  imageAlt: z.preprocess((value) => value === '' ? undefined : value, z.string().trim().min(1).max(IMAGE_ALT_MAX_LENGTH).optional()),
  imageFocus: imageFocusSchema.optional(),
  imageZoom: z.number().min(1).max(6).optional(),
  audioSourceType: z.enum(['url', 'youtube', 'base64', 'upload']).optional(),
  audioUrl: audioUrlSchema,
  youtubeVideoId: optionalNonEmptyString
    .transform((value) => value === undefined ? undefined : normalizeYouTubeVideoId(value) ?? value)
    .optional(),
  youtubeMode: z.enum(YOUTUBE_CLIP_MODES).optional(),
  /** Quick-guess mode ("name that tune"): the answer clock starts with the clip and answers count while it plays. */
  answerFromClipStart: z.boolean().optional(),
  uploadedMediaId: optionalNonEmptyString,
  uploadedMediaName: optionalNonEmptyString,
  uploadedMediaMimeType: optionalNonEmptyString,
  audioStartSec: z.number().nonnegative().default(0),
  audioEndSec: z.number().nonnegative().optional(),
  audioDurationSec: z.number().positive().optional(),
  options: z.array(z.string().trim().min(1).max(150)).max(4),
  correctOptionIndex: z.number().int().min(0),
  slider: sliderSchema.optional(),
  acceptedAnswers: z.array(z.string().trim().min(1).max(TEXT_MAX_LENGTH)).max(TEXT_MAX_ACCEPTED).optional(),
  timeLimit: z.number().int().min(5).max(120).default(DEFAULT_TIME_LIMIT_SEC),
  pointsWeight: z.number().min(0.01).max(100).default(1),
  /** Who answers: everybody (the default, left out), the first to buzz in, or one picked Player. */
  delivery: z.enum(DELIVERIES).optional(),
  buzzer: buzzerSettingsSchema.optional(),
  single: z.object({ pick: z.enum(SINGLE_PICKS) }).optional(),
  /** Spoken-answer questions: what the Host judges. */
  parts: z.array(answerPartSchema).max(ORAL_MAX_PARTS).optional(),
}).superRefine((question, context) => {
  const kind = questionKindOf(question);
  const answerless = kind === 'SLIDER' || kind === 'TEXT' || kind === 'ORAL';
  if (kind === 'ORAL' && question.delivery !== 'buzzer') {
    context.addIssue({ code: 'custom', path: ['delivery'], message: 'A spoken answer needs a Player who buzzes in.' });
  }
  if (question.buzzer && question.delivery !== 'buzzer') {
    context.addIssue({ code: 'custom', path: ['buzzer'], message: 'Buzzer settings need the buzzer delivery.' });
  }
  if (question.single && question.delivery !== 'single') {
    context.addIssue({ code: 'custom', path: ['single'], message: 'Pick settings need the single delivery.' });
  }
  if (question.delivery === 'buzzer' && (kind === 'ORDERING' || kind === 'SLIDER')) {
    context.addIssue({ code: 'custom', path: ['delivery'], message: 'Ordering and slider questions cannot use the buzzer.' });
  }
  if (question.buzzer?.bid) {
    if (question.delivery !== 'buzzer') context.addIssue({ code: 'custom', path: ['buzzer', 'bid'], message: 'Bidding needs the buzzer delivery.' });
    if (!question.audioSourceType || (question.audioEndSec === undefined && question.audioDurationSec === undefined)) {
      context.addIssue({ code: 'custom', path: ['buzzer', 'bid'], message: 'Bidding needs a clip with a set end or length.' });
    }
    // Bidding on something nobody can see would be a blind guess: one part of a spoken answer must be shown.
    if (kind === 'ORAL' && !(question.parts ?? []).some((part) => part.visibility === 'shown')) {
      context.addIssue({ code: 'custom', path: ['parts'], message: 'Bidding needs one part of the answer to be shown to the Players.' });
    }
  }
  if (question.buzzer?.dropWrongTile && kind !== 'CHOICE') {
    context.addIssue({ code: 'custom', path: ['buzzer'], message: 'Only multiple-choice questions can drop a wrong tile.' });
  }
  if (question.parts && kind !== 'ORAL') {
    context.addIssue({ code: 'custom', path: ['parts'], message: 'Only spoken-answer questions have parts to judge.' });
  }
  if (answerless && question.options.length !== 0) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Slider, text and spoken-answer questions have no answer options.' });
  }
  if (!answerless && question.options.length < 2) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Use between 2 and 4 answers.' });
  }
  if (kind === 'TRUE_FALSE' && question.options.length !== 2) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'True/false questions need exactly two answers.' });
  }
  if (kind === 'ORDERING' &&
    (question.options.length < ORDERING_MIN_ITEMS || question.options.length > ORDERING_MAX_ITEMS)) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Ordering questions need 2 to 4 items.' });
  }
  if ((kind === 'ORDERING' || answerless) && question.correctOptionIndex !== 0) {
    context.addIssue({
      code: 'custom',
      path: ['correctOptionIndex'],
      message: 'Ordering, slider, text and spoken-answer questions keep correctOptionIndex at 0.',
    });
  }
  if (!answerless && question.correctOptionIndex >= question.options.length) {
    context.addIssue({
      code: 'custom',
      path: ['correctOptionIndex'],
      message: 'Choose a correct answer from the available options.',
    });
  }
  if (kind === 'SLIDER') {
    const { slider } = question;
    if (!slider || !sliderTrackIsValid(slider)) {
      context.addIssue({ code: 'custom', path: ['slider'], message: 'Slider needs min < max and a step that divides the range into at most 1000 steps.' });
    } else if (slider.correct < slider.min || slider.correct > slider.max ||
      Math.abs((slider.correct - slider.min) / slider.step - Math.round((slider.correct - slider.min) / slider.step)) > 1e-9) {
      context.addIssue({ code: 'custom', path: ['slider', 'correct'], message: 'The correct value must lie on the slider.' });
    } else if (slider.tolerance > slider.max - slider.min) {
      context.addIssue({ code: 'custom', path: ['slider', 'tolerance'], message: 'Tolerance is wider than the slider.' });
    }
  } else if (question.slider) {
    context.addIssue({ code: 'custom', path: ['slider'], message: 'Only slider questions have a slider.' });
  }
  if (kind === 'TEXT') {
    const accepted = question.acceptedAnswers ?? [];
    if (accepted.length === 0 || accepted.some((answer) => normalizeAnswerText(answer) === '')) {
      context.addIssue({ code: 'custom', path: ['acceptedAnswers'], message: 'Add at least one accepted answer.' });
    }
  } else if (question.acceptedAnswers) {
    context.addIssue({ code: 'custom', path: ['acceptedAnswers'], message: 'Only text questions have accepted answers.' });
  }
  if (question.audioEndSec !== undefined && question.audioDurationSec !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['audioDurationSec'],
      message: 'Set either audioEndSec or audioDurationSec, not both.',
    });
  }
  if (question.audioEndSec !== undefined && question.audioStartSec >= question.audioEndSec) {
    context.addIssue({
      code: 'custom',
      path: ['audioEndSec'],
      message: 'Audio must end after its start time.',
    });
  }
  if (question.audioSourceType === 'url' && (!question.audioUrl || !isHttpUrl(question.audioUrl))) {
    context.addIssue({ code: 'custom', path: ['audioUrl'], message: 'Add an HTTP(S) audio/video URL.' });
  }
  if (question.audioSourceType === 'base64' &&
    (!question.audioUrl || !dataUrlIsValid(question.audioUrl, audioMimeTypes))) {
    context.addIssue({ code: 'custom', path: ['audioUrl'], message: 'Add a supported Base64 audio/video Data URL up to 2 MiB.' });
  }
  if (question.audioSourceType === 'youtube' &&
    (!question.youtubeVideoId || !YOUTUBE_VIDEO_ID_PATTERN.test(question.youtubeVideoId))) {
    context.addIssue({
      code: 'custom',
      path: ['youtubeVideoId'],
      message: 'Add a valid 11-character YouTube video id or URL.',
    });
  }
});

export const quizPackageSchema = z.object({
  title: z.string().trim().min(1, 'Give your quiz a title.'),
  description: z.string().trim().default(''),
  icon: z.enum(QUIZ_ICON_IDS).optional(),
  color: z.enum(QUIZ_COLOR_IDS).optional(),
  language: z.enum(QUIZ_LANGUAGES).optional(),
  /** The set of Room rules the author recommends for this quiz; the Host can change it. */
  suggestedRules: z.enum(ROOM_PRESET_IDS).optional(),
  translations: quizTranslationsSchema.optional(),
  questions: z.array(questionSchema).min(1, 'Add at least one question.'),
}).superRefine((quiz, context) => {
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  for (const [language, translation] of Object.entries(quiz.translations ?? {})) {
    if (language === baseLanguageOf(quiz)) {
      context.addIssue({ code: 'custom', path: ['translations', language], message: 'A translation cannot use the quiz base language.' });
      continue;
    }
    for (const [id, entry] of Object.entries(translation.questions)) {
      const question = byId.get(id);
      const path = ['translations', language, 'questions', id];
      if (!question) {
        context.addIssue({ code: 'custom', path, message: 'Translation refers to a question that does not exist.' });
      } else if (entry.options.length !== 0 && entry.options.length !== question.options.length) {
        context.addIssue({ code: 'custom', path: [...path, 'options'], message: 'A translation needs the same number of answers as the question.' });
      } else if (entry.acceptedAnswers && questionKindOf(question) !== 'TEXT') {
        context.addIssue({ code: 'custom', path: [...path, 'acceptedAnswers'], message: 'Only text questions have accepted answers.' });
      }
    }
  }
});
const pendingMediaUploadSchema = z.object({
  questionId: z.string().min(1),
  questionIndex: z.number().int().nonnegative(),
  expectedName: z.string().min(1),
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
  demoKey?: 'koala' | 'beaver';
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
  demoKey?: 'koala' | 'beaver';
  pendingMediaUploads?: PendingMediaUpload[];
  quiz: QuizPackage;
};

export type Player = {
  id: string;
  token: string;
  nickname: string;
  score: number;
  rank?: number;
  connected: boolean;
  teamId?: string;
  /** Language of the Player's interface, used to show questions in their own language. */
  language?: QuizLanguage;
  lastAnswer?: number;
  lastAnswerText?: string;
  correctAnswers: number;
  reactionMs: number;
  roundScore?: number;
  roundReactionMs?: number;
  lastCorrect?: boolean;
  /** Lives left; 0 means out of the game. Absent in games without lives. */
  lives?: number;
};

export type Team = { id: string; name: string; color: string };
/** Whether Players see questions in their own language (when translated) or in the Host's. */
export type PlayerLanguageMode = 'OWN' | 'ROOM';
type GameMode = 'SOLO' | 'TEAMS';
export type TeamAssignmentMode = 'AUTO' | 'MANUAL';
export type ScoringMode = 'FIXED' | 'DYNAMIC';
export type Phase = 'LOBBY' | 'QUESTION_ACTIVE' | 'ROUND_SUMMARY' | 'FINAL_PODIUM';
export type PendingJoin = { id: string; nickname: string; teamId?: string };
/** One go at a buzzer question: who claimed the floor and how the Host judged it. */
/** What an auto-judged Player answered when they held the floor (a tile, or a typed text). */
export type BuzzAnswer = { option: number; text?: string };
export type BuzzAttempt = { attempt: number; playerId: string; claimedAt: number; verdict: 'correct' | 'wrong'; answer?: BuzzAnswer };
/** The state of an open question whose delivery is the buzzer (Host side). */
/** The auction before the clip plays: Players bid how many seconds of it they need, each bid has to go lower than the best one. */
type BidState = {
  /** Whole seconds of the clip; a bid is between 1 and this. */
  length: number;
  /** When bidding ends if nobody bids lower (Host clock); every bid moves it. */
  endsAt: number;
  best?: { playerId: string; seconds: number };
  /** Bidding is over: the best bid (if any) decides how much of the clip is played. */
  done?: boolean;
};
export type BuzzState = {
  bid?: BidState;
  /** Counts up after every wrong answer, so a late claim from an earlier go is refused. */
  attempt: number;
  /** ARMED: anybody not blocked may buzz in. HELD: `holder` has the floor and the Host judges the answer. */
  step: 'ARMED' | 'HELD';
  /** When this attempt was armed (Host clock); the winner's reaction time is measured from here. */
  armedAt: number;
  holder?: string;
  claimedAt?: number;
  /** When the Player who holds the floor should be done; a signal only, nothing is cut off. */
  answerBy?: number;
  /** Players who may not buzz in again after a wrong answer. */
  blocked: string[];
  /** Time left on the question when the floor was taken, given back when it is released. */
  pausedMs?: number;
  attempts: BuzzAttempt[];
};
/** What a Player is told about the buzzer. */
type PublicBid = { length: number; endsAt: number; done: boolean; bestSeconds?: number; bestNickname?: string; mine?: boolean };
export type PublicBuzz = {
  bid?: PublicBid;
  attempt: number;
  step: 'ARMED' | 'HELD';
  holderId?: string;
  holderNickname?: string;
  answerBy?: number;
  /** True when this Player may not buzz in during this attempt. */
  blocked: boolean;
  /** Choice questions with `dropWrongTile`: the tiles earlier wrong answers took out for everybody. */
  dropped?: number[];
};
export type RoomSnapshot = {
  phase: Phase;
  quiz: Quiz;
  questionIndex: number;
  players: Player[];
  teams: Team[];
  teamMode: boolean;
  teamAssignment?: TeamAssignmentMode;
  scoringMode?: ScoringMode;
  /** Host rules for this Room (player limit, late joining, shuffling, ...). Absent in Rooms saved before they existed. */
  options?: RoomOptions;
  /** Players waiting for the Host to accept them (manual approval); never sent to Players. */
  pendingJoins?: PendingJoin[];
  playerLanguage?: PlayerLanguageMode;
  endsAt?: number;
  correctOptionIndex?: number;
  roundAnswers: number;
  podiumReadyEmitted?: boolean;
  finalPodium?: FinalPodium;
  startTime?: number;
  answerWindowStartTime?: number;
  audioClipActive?: boolean;
  clipPending?: boolean;
  answers?: Record<string, RoundAnswerEntry>;
  /** Present while a question with the buzzer delivery is open (and kept in the summary for the record). */
  buzz?: BuzzState;
  /** Single delivery: the Player (id) who answers the open question; the others wait. Kept in the summary. */
  target?: string;
  /** The Player (id) the last correct answerer picked to be asked next; used by the next question and then cleared. */
  nextTarget?: string;
  /** One record per finished question, in play order. */
  history?: RoundRecord[];
};
/** What one Player did in one finished question; kept for the end-of-game results export. */
type RoundPlayerResult = {
  playerId: string;
  /** Buzzer questions: how many times this Player took the floor. */
  buzzes?: number;
  answered: boolean;
  selectedOption?: number;
  /** The typed answer of a short text question. */
  text?: string;
  correct: boolean;
  /** Milliseconds from the start of the answer window to the answer. */
  elapsedMs?: number;
  points: number;
  speedBonus: number;
  answeredDuringAudioClip?: boolean;
};
export type RoundRecord = { questionIndex: number; results: RoundPlayerResult[]; attempts?: BuzzAttempt[] };
export type RoundAnswerEntry = {
  selectedOption: number;
  text?: string;
  timestamp: number;
  answeredDuringAudioClip: boolean;
};
export type PublicPlayer = Omit<Player, 'token' | 'lastAnswer' | 'lastAnswerText' | 'lastCorrect' | 'roundScore' | 'roundReactionMs'> & {
  lastAnswer?: number;
  lastAnswerText?: string;
  lastCorrect?: boolean;
  roundScore?: number;
};
export type PublicQuestion = Pick<Question, 'id' | 'text' | 'options' | 'timeLimit' | 'kind' | 'youtubeMode' | 'delivery'> & { slider?: PublicSliderConfig };
export type PlayerUiPhase = 'LOBBY' | 'ANSWERING' | 'ANSWER_SENT' | 'ROUND_RESULT' | 'FINAL_PODIUM';
type PlayerTeamInfo = {
  teamId: string;
  teamName: string;
  teamColor: string;
  teamScore?: number;
  teamRank?: number;
};
type PlayerCurrentQuestion = {
  questionIndex: number;
  startTime: number;
  timeLimit: number;
  optionsCount: number;
  audioClipActive?: boolean;
  audioClipDurationSec?: number;
  answerWindowStartTime?: number;
};
export type RoundResultSummary = {
  isCorrect: boolean;
  scoreGained: number;
  currentScore: number;
  currentRank: number;
  correctAnswersCount: number;
  totalQuestions: number;
  answerTimeMs?: number;
  speedBonus?: number;
  teamScore?: number;
  teamRank?: number;
};
export type PlayerRoomSnapshot = Omit<RoomSnapshot, 'quiz' | 'players' | 'correctOptionIndex' | 'options' | 'pendingJoins' | 'buzz' | 'target' | 'nextTarget'> & {
  /** False when the Host hides the ranking after each question. */
  showRoundRanking?: boolean;
  /** True when the Host does not let Players change an answer once sent. */
  answerLocked?: boolean;
  quiz: Pick<Quiz, 'id' | 'title' | 'description'> & { questions: PublicQuestion[] };
  players: PublicPlayer[];
  self: PublicPlayer;
  uiPhase?: PlayerUiPhase;
  currentQuestion?: PlayerCurrentQuestion;
  teamInfo?: PlayerTeamInfo;
  teamScore?: number;
  teamRank?: number;
  lastCorrectOption?: number | null;
  lastCorrectText?: string | null;
  buzz?: PublicBuzz;
  /** Single delivery: who answers this question. */
  single?: { targetId: string; targetNickname: string };
  /** Sent only to the Player who may pick who is asked next. */
  nominate?: { choices: Array<{ id: string; nickname: string; lives: number }>; chosenId?: string };
  lastRoundResult?: RoundResultSummary | null;
  finalPodium?: FinalPodium;
};
type RoomConfig = {
  gameMode: GameMode;
  teams: Team[];
  teamAssignment: TeamAssignmentMode;
};
type FinalStanding = {
  playerId: string;
  nickname: string;
  score: number;
  rank: number;
  correctAnswersCount: number;
  totalQuestions: number;
  teamId?: string;
};
export type FinalPodium = {
  finalStandings: FinalStanding[];
  teamStandings?: TeamStanding[];
  mvp: { playerId: string; nickname: string } | null;
};
type ActiveQuestionTiming = {
  startTime: number;
  answerWindowStartTime?: number;
  timeLimit: number;
  audioClipActive: boolean;
  /** Set once the answer window has a known end (only questions that answer from the start of the clip need it). */
  endsAt?: number;
};
export type HostState = {
  status: Phase;
  podiumReadyEmitted: boolean;
  roomConfig: RoomConfig;
  scoringMode: ScoringMode;
  playerLanguage?: PlayerLanguageMode;
  quizData: QuizPackage;
  currentQuestionIndex: number;
  players: Record<string, Player>;
  roundAnswers: Record<string, RoundAnswerEntry>;
  lastCorrectOption: number | null;
  currentQuestionTiming: ActiveQuestionTiming | null;
  teamsState?: Record<string, TeamStanding>;
  lastActiveTimestamp: number;
};
export type HostStatePersistence = {
  hostState: HostState;
  quizId: string;
  audioClipPending?: boolean;
  finalPodium?: FinalPodium;
  history?: RoundRecord[];
};
export type TeamStanding = {
  team: Team;
  /** Sum of the members' points (informational). */
  totalScore: number;
  /** Average points per member, rounded; the value teams are ranked and shown by. */
  averageScore: number;
  membersCount: number;
  rank: number;
};

const playerStateSchema = z.object({
  id: z.string().min(1),
  token: z.string().min(1),
  nickname: z.string(),
  score: z.number(),
  rank: z.number().int().optional(),
  connected: z.boolean(),
  teamId: z.string().optional(),
  language: z.enum(QUIZ_LANGUAGES).optional(),
  lastAnswer: z.number().int().optional(),
  lastAnswerText: z.string().max(TEXT_MAX_LENGTH).optional(),
  correctAnswers: z.number().int().nonnegative(),
  reactionMs: z.number().nonnegative(),
  lives: z.number().int().nonnegative().max(5).optional(),
  roundScore: z.number().optional(),
  roundReactionMs: z.number().nonnegative().optional(),
  lastCorrect: z.boolean().optional(),
});
const teamSchema = z.object({ id: z.string().min(1), name: z.string().min(1), color: z.string().min(1) });
const roundAnswerSchema = z.object({
  selectedOption: z.number().int().nonnegative(),
  text: z.string().max(TEXT_MAX_LENGTH).optional(),
  timestamp: z.number(),
  answeredDuringAudioClip: z.boolean(),
});
const teamStandingSchema = z.object({
  team: teamSchema,
  totalScore: z.number(),
  averageScore: z.number().default(0),
  membersCount: z.number().int().nonnegative(),
  rank: z.number().int().positive(),
});
export const finalPodiumSchema = z.object({
  finalStandings: z.array(z.object({
    playerId: z.string(),
    nickname: z.string(),
    score: z.number(),
    rank: z.number().int(),
    correctAnswersCount: z.number().int(),
    totalQuestions: z.number().int(),
    teamId: z.string().optional(),
  })),
  teamStandings: z.array(teamStandingSchema).optional(),
  mvp: z.object({ playerId: z.string(), nickname: z.string() }).nullable(),
});
const activeQuestionTimingSchema = z.object({
  startTime: z.number(),
  answerWindowStartTime: z.number().optional(),
  timeLimit: z.number().positive(),
  audioClipActive: z.boolean(),
  endsAt: z.number().optional(),
});

export const hostStateSchema = z.object({
  status: z.enum(['LOBBY', 'QUESTION_ACTIVE', 'ROUND_SUMMARY', 'FINAL_PODIUM']),
  podiumReadyEmitted: z.boolean(),
  roomConfig: z.object({
    gameMode: z.enum(['SOLO', 'TEAMS']),
    teams: z.array(teamSchema),
    teamAssignment: z.enum(['AUTO', 'MANUAL']),
  }),
  scoringMode: z.enum(['FIXED', 'DYNAMIC']),
  playerLanguage: z.enum(['OWN', 'ROOM']).optional(),
  quizData: quizPackageSchema,
  currentQuestionIndex: z.number().int().nonnegative(),
  players: z.record(z.string(), playerStateSchema),
  roundAnswers: z.record(z.string(), roundAnswerSchema),
  lastCorrectOption: z.number().int().nonnegative().nullable(),
  currentQuestionTiming: activeQuestionTimingSchema.nullable(),
  teamsState: z.record(z.string(), teamStandingSchema).optional(),
  lastActiveTimestamp: z.number().finite(),
}).superRefine((state, context) => {
  const isTeamsRoom = state.roomConfig.gameMode === 'TEAMS';
  if (isTeamsRoom && (state.roomConfig.teams.length < 2 || state.roomConfig.teams.length > 6)) {
    context.addIssue({ code: 'custom', path: ['roomConfig', 'teams'], message: 'Team Rooms need between 2 and 6 teams.' });
  }
  if (!isTeamsRoom && state.roomConfig.teams.length !== 0) {
    context.addIssue({ code: 'custom', path: ['roomConfig', 'teams'], message: 'Solo Rooms cannot include teams.' });
  }
  if (state.currentQuestionIndex >= state.quizData.questions.length) {
    context.addIssue({ code: 'custom', path: ['currentQuestionIndex'], message: 'Question index is outside the quiz.' });
  }
  if (state.status === 'QUESTION_ACTIVE' && !state.currentQuestionTiming) {
    context.addIssue({ code: 'custom', path: ['currentQuestionTiming'], message: 'Active questions need timing state.' });
  }
  if (state.status !== 'QUESTION_ACTIVE' && state.currentQuestionTiming) {
    context.addIssue({ code: 'custom', path: ['currentQuestionTiming'], message: 'Inactive rooms cannot have active question timing.' });
  }
  const question = state.quizData.questions[state.currentQuestionIndex];
  if (question && state.currentQuestionTiming &&
    state.currentQuestionTiming.timeLimit !== question.timeLimit) {
    context.addIssue({ code: 'custom', path: ['currentQuestionTiming', 'timeLimit'], message: 'Timing does not match the current question.' });
  }
  if (question && state.lastCorrectOption !== null && state.lastCorrectOption >= answerCount(question)) {
    context.addIssue({ code: 'custom', path: ['lastCorrectOption'], message: 'Correct option is outside the current question.' });
  }
  if (question) {
    for (const [token, answer] of Object.entries(state.roundAnswers)) {
      if (answer.selectedOption >= answerCount(question)) {
        context.addIssue({
          code: 'custom',
          path: ['roundAnswers', token, 'selectedOption'],
          message: 'Answer option is outside the current question.',
        });
      }
    }
  }
  for (const [playerId, player] of Object.entries(state.players)) {
    if (player.id !== playerId) {
      context.addIssue({ code: 'custom', path: ['players', playerId, 'id'], message: 'Player id must match its HostState key.' });
    }
  }
});
const buzzAttemptSchema = z.object({
  attempt: z.number().int().nonnegative(),
  playerId: z.string().min(1),
  claimedAt: z.number().finite(),
  verdict: z.enum(['correct', 'wrong']),
  answer: z.object({ option: z.number().int().nonnegative(), text: z.string().max(TEXT_MAX_LENGTH).optional() }).optional(),
});
const bidStateSchema = z.object({
  length: z.number().int().min(1).max(3600),
  endsAt: z.number().finite(),
  best: z.object({ playerId: z.string().min(1), seconds: z.number().int().min(1).max(3600) }).optional(),
  done: z.boolean().optional(),
});
const buzzStateSchema = z.object({
  bid: bidStateSchema.optional(),
  attempt: z.number().int().nonnegative(),
  step: z.enum(['ARMED', 'HELD']),
  armedAt: z.number().finite(),
  holder: z.string().min(1).optional(),
  claimedAt: z.number().finite().optional(),
  answerBy: z.number().finite().optional(),
  blocked: z.array(z.string()),
  pausedMs: z.number().finite().nonnegative().optional(),
  attempts: z.array(buzzAttemptSchema),
});
const roundRecordSchema = z.object({
  questionIndex: z.number().int().nonnegative(),
  attempts: z.array(buzzAttemptSchema).optional(),
  results: z.array(z.object({
    buzzes: z.number().int().nonnegative().optional(),
    playerId: z.string().min(1),
    answered: z.boolean(),
    selectedOption: z.number().int().nonnegative().optional(),
    text: z.string().max(TEXT_MAX_LENGTH).optional(),
    correct: z.boolean(),
    elapsedMs: z.number().nonnegative().optional(),
    points: z.number(),
    speedBonus: z.number(),
    answeredDuringAudioClip: z.boolean().optional(),
  })),
});
const hostStateExtrasSchema = z.object({
  quizId: z.string().min(1),
  options: roomOptionsSchema.optional(),
  audioClipPending: z.boolean().optional(),
  finalPodium: finalPodiumSchema.optional(),
  history: z.array(roundRecordSchema).optional(),
  buzz: buzzStateSchema.optional(),
  target: z.string().min(1).optional(),
  nextTarget: z.string().min(1).optional(),
});
export const persistedHostSessionSchema = z.object({
  roomId: z.string(),
  roomKey: z.string(),
  hostState: hostStateSchema,
  ...hostStateExtrasSchema.shape,
});

export const playerRoomSnapshotSchema = z.object({
  phase: z.enum(['LOBBY', 'QUESTION_ACTIVE', 'ROUND_SUMMARY', 'FINAL_PODIUM']),
  quiz: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    questions: z.array(z.object({
      id: z.string(),
      text: z.string(),
      options: z.array(z.string()),
      timeLimit: z.number().int(),
      kind: z.enum(ALL_QUESTION_KINDS).optional(),
      youtubeMode: z.enum(YOUTUBE_CLIP_MODES).optional(),
      delivery: z.enum(DELIVERIES).optional(),
      slider: z.object({ min: z.number(), max: z.number(), step: z.number().positive() }).optional(),
    })),
  }),
  questionIndex: z.number().int().nonnegative(),
  players: z.array(z.object({
    id: z.string(),
    nickname: z.string(),
    score: z.number(),
    rank: z.number().int().optional(),
    connected: z.boolean(),
    teamId: z.string().optional(),
    correctAnswers: z.number().int(),
    reactionMs: z.number(),
    lives: z.number().int().nonnegative().max(5).optional(),
    lastCorrect: z.boolean().optional(),
    roundScore: z.number().optional(),
    lastAnswer: z.number().int().optional(),
  })),
  self: z.object({
    id: z.string(),
    nickname: z.string(),
    score: z.number(),
    rank: z.number().int().optional(),
    connected: z.boolean(),
    teamId: z.string().optional(),
    correctAnswers: z.number().int(),
    reactionMs: z.number(),
    lives: z.number().int().nonnegative().max(5).optional(),
    lastCorrect: z.boolean().optional(),
    roundScore: z.number().optional(),
    lastAnswer: z.number().int().optional(),
    lastAnswerText: z.string().max(TEXT_MAX_LENGTH).optional(),
  }),
  uiPhase: z.enum(['LOBBY', 'ANSWERING', 'ANSWER_SENT', 'ROUND_RESULT', 'FINAL_PODIUM']).optional(),
  single: z.object({ targetId: z.string().min(1), targetNickname: z.string().max(60) }).optional(),
  nominate: z.object({
    choices: z.array(z.object({ id: z.string().min(1), nickname: z.string().max(60), lives: z.number().int().nonnegative().max(5) })).max(60),
    chosenId: z.string().min(1).optional(),
  }).optional(),
  buzz: z.object({
    bid: z.object({
      length: z.number().int().min(1).max(3600), endsAt: z.number().finite(), done: z.boolean(),
      bestSeconds: z.number().int().min(1).max(3600).optional(), bestNickname: z.string().max(60).optional(), mine: z.boolean().optional(),
    }).optional(),
    attempt: z.number().int().nonnegative(),
    step: z.enum(['ARMED', 'HELD']),
    holderId: z.string().optional(),
    holderNickname: z.string().optional(),
    dropped: z.array(z.number().int().nonnegative()).max(10).optional(),
    answerBy: z.number().finite().optional(),
    blocked: z.boolean(),
  }).optional(),
  currentQuestion: z.object({
    questionIndex: z.number().int().nonnegative(),
    startTime: z.number(),
    timeLimit: z.number().positive(),
    optionsCount: z.number().int().positive(),
    audioClipActive: z.boolean().optional(),
    audioClipDurationSec: z.number().positive().optional(),
    answerWindowStartTime: z.number().optional(),
  }).optional(),
  teamInfo: z.object({
    teamId: z.string(),
    teamName: z.string(),
    teamColor: z.string(),
    teamScore: z.number().optional(),
    teamRank: z.number().int().optional(),
  }).optional(),
  teamScore: z.number().optional(),
  teamRank: z.number().int().optional(),
  teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
  teamMode: z.boolean(),
  teamAssignment: z.enum(['AUTO', 'MANUAL']).optional(),
  scoringMode: z.enum(['FIXED', 'DYNAMIC']).optional(),
  showRoundRanking: z.boolean().optional(),
  answerLocked: z.boolean().optional(),
  endsAt: z.number().optional(),
  roundAnswers: z.number().int().nonnegative(),
  podiumReadyEmitted: z.boolean().optional(),
  lastCorrectOption: z.number().int().nonnegative().nullable().optional(),
  lastCorrectText: z.string().nullable().optional(),
  lastRoundResult: z.object({
    isCorrect: z.boolean(),
    scoreGained: z.number(),
    currentScore: z.number(),
    currentRank: z.number().int(),
    correctAnswersCount: z.number().int(),
    totalQuestions: z.number().int(),
    answerTimeMs: z.number().nonnegative().optional(),
    speedBonus: z.number().nonnegative().optional(),
    teamScore: z.number().optional(),
    teamRank: z.number().int().optional(),
  }).nullable().optional(),
  startTime: z.number().optional(),
  answerWindowStartTime: z.number().optional(),
  audioClipActive: z.boolean().optional(),
  clipPending: z.boolean().optional(),
  finalPodium: z.object({
    finalStandings: z.array(z.object({
      playerId: z.string(),
      nickname: z.string(),
      score: z.number(),
      rank: z.number().int(),
      correctAnswersCount: z.number().int(),
      totalQuestions: z.number().int(),
      teamId: z.string().optional(),
    })),
    teamStandings: z.array(z.object({
      team: z.object({ id: z.string(), name: z.string(), color: z.string() }),
      totalScore: z.number(),
      averageScore: z.number().default(0),
      membersCount: z.number().int(),
      rank: z.number().int(),
    })).optional(),
    mvp: z.object({ playerId: z.string(), nickname: z.string() }).nullable(),
  }).optional(),
}).superRefine((snapshot, context) => {
  if (snapshot.questionIndex >= snapshot.quiz.questions.length) {
    context.addIssue({ code: 'custom', path: ['questionIndex'], message: 'Question index is outside the quiz.' });
  }
  if (!snapshot.players.some((player) => player.id === snapshot.self.id)) {
    context.addIssue({ code: 'custom', path: ['self'], message: 'The current player is missing from the snapshot.' });
  }
});

export function sanitizeNickname(value: string): string {
  return value
    .normalize('NFC')
    .replace(/<[^>]*>/g, '')
    // Control, zero-width, bidi and filler characters render as nothing: they would allow blank names
    // and impostors that look identical to an existing Player.
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateQuiz(value: unknown): { quiz?: Quiz; error?: string } {
  const parsed = quizPackageSchema.safeParse(value);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'This quiz is not valid.' };
  }
  const seenQuestionIds = new Set<string>();
  const questions = parsed.data.questions.map((question) => {
    const id = seenQuestionIds.has(question.id) ? crypto.randomUUID() : question.id;
    seenQuestionIds.add(id);
    return id === question.id ? question : { ...question, id };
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
      ...(value && typeof value === 'object' && 'demoKey' in value &&
        (value.demoKey === 'koala' || value.demoKey === 'beaver') ? { demoKey: value.demoKey } : {}),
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
  | 'correctAnswer' | 'timeLimit' | 'pointsWeight' | 'audioUrl' | 'audioBase64' | 'audioStart'
  | 'audioEnd' | 'audioBoth' | 'youtube' | 'slider' | 'sliderCorrect' | 'sliderTolerance' | 'acceptedAnswers'
  | 'trueFalseCount' | 'orderingCount' | 'noOptions' | 'correctIndexZero' | 'strayField'
  | 'oralNeedsBuzzer' | 'buzzerKind' | 'buzzerSettings' | 'singleSettings' | 'bidNeedsBuzzer' | 'bidNeedsClip'
  | 'bidNeedsShownPart' | 'dropTileKind' | 'partsKind'
  | 'translationBase' | 'translationQuestion' | 'translationOptions' | 'translationAccepted' | 'other';

function translationIssueCode(path: ReadonlyArray<PropertyKey>, message: string): QuizIssueCode {
  if (message.startsWith('A translation cannot')) return 'translationBase';
  if (message.startsWith('Translation refers')) return 'translationQuestion';
  if (message.startsWith('A translation needs')) return 'translationOptions';
  if (message.startsWith('Only text') && path.includes('acceptedAnswers')) return 'translationAccepted';
  return 'other';
}

export function issueCodeFor(path: ReadonlyArray<PropertyKey>, message: string): QuizIssueCode {
  const [root, , field, sub] = path;
  if (root === 'title') return 'title';
  if (root === 'translations') return translationIssueCode(path, message);
  if (root !== 'questions') return 'other';
  if (path.length <= 2) return 'questionsMin';
  switch (field) {
    case 'delivery': return message.startsWith('A spoken') ? 'oralNeedsBuzzer' : 'buzzerKind';
    case 'buzzer':
      if (sub === 'bid') return message.startsWith('Bidding needs a clip') ? 'bidNeedsClip' : 'bidNeedsBuzzer';
      return message.startsWith('Only multiple') ? 'dropTileKind' : 'buzzerSettings';
    case 'single': return 'singleSettings';
    case 'parts': return message.startsWith('Bidding') ? 'bidNeedsShownPart' : 'partsKind';
    case 'text': return 'questionText';
    case 'imageUrl': return 'imageUrl';
    case 'options':
      if (sub !== undefined) return 'answerText';
      if (message.startsWith('True/false')) return 'trueFalseCount';
      if (message.startsWith('Ordering')) return 'orderingCount';
      if (message.startsWith('Slider, text')) return 'noOptions';
      return 'answerCount';
    case 'correctOptionIndex': return message.startsWith('Ordering, slider') ? 'correctIndexZero' : 'correctAnswer';
    case 'slider':
      if (message.startsWith('Only slider')) return 'strayField';
      return sub === 'correct' ? 'sliderCorrect' : sub === 'tolerance' ? 'sliderTolerance' : 'slider';
    case 'acceptedAnswers': return message.startsWith('Only text') ? 'strayField' : 'acceptedAnswers';
    case 'timeLimit': return 'timeLimit';
    case 'pointsWeight': return 'pointsWeight';
    case 'audioUrl': return message.includes('Base64') || message.includes('Data URL') ? 'audioBase64' : 'audioUrl';
    case 'audioStartSec': return 'audioStart';
    case 'audioEndSec': return 'audioEnd';
    case 'audioDurationSec': return message.includes('not both') ? 'audioBoth' : 'audioEnd';
    case 'youtubeVideoId': return 'youtube';
    default: return 'other';
  }
}

export function collectQuizIssues(value: unknown): QuizIssue[] {
  const parsed = quizPackageSchema.safeParse(value);
  if (parsed.success) return [];
  const seen = new Set<string>();
  const issues: QuizIssue[] = [];
  for (const issue of parsed.error.issues) {
    const [root, index] = issue.path;
    const questionIndex = root === 'questions' && typeof index === 'number' ? index : undefined;
    const code = issueCodeFor(issue.path, issue.message);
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
  const { title, description, questions, icon, color, language, translations } = quiz;
  return {
    title, description, questions, language: language ?? 'en',
    ...(translations && Object.keys(translations).length ? { translations } : {}),
    ...(icon ? { icon } : {}), ...(color ? { color } : {}),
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
