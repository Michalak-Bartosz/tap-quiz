import { z } from 'zod';
import {
  ORDERING_MAX_ITEMS,
  ORDERING_MIN_ITEMS,
  QUESTION_KINDS,
  TEXT_MAX_ACCEPTED,
  TEXT_MAX_LENGTH,
  answerCount,
  normalizeAnswerText,
  correctAnswerText,
  playerOptions,
  questionKindOf,
  questionSlotCount,
  type PublicSliderConfig,
  sliderTrackIsValid,
} from './questionTypes';

import { DEMO_BEAVER_MP3, DEMO_BEAVER_PNG, DEMO_BEAVER_WEBM, DEMO_KOALA_MP3, DEMO_KOALA_PNG, DEMO_KOALA_WEBM } from './demoMedia';

export * from './questionTypes';

const DEFAULT_TIME_LIMIT_SEC = 20;
const DEFAULT_BASE_POINTS = 1000;
export const CUSTOM_QUIZZES_KEY = 'tapquiz_custom_quizzes_v1';
export const MAX_EMBEDDED_MEDIA_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOADED_MEDIA_BYTES = 10 * 1024 * 1024;
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS } from './quizIconCatalog';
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
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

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

function dataUrlIsValid(value: string, allowedMimeTypes: string[]): boolean {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(value);
  if (!match || !allowedMimeTypes.includes(match[1])) return false;
  const size = decodedBase64Bytes(match[2]);
  return size !== null && size <= MAX_EMBEDDED_MEDIA_BYTES;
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

export const questionSchema = z.object({
  id: z.string().trim().min(1, 'Every question needs an id.'),
  text: z.string().trim().min(3, 'Question text must contain at least 3 characters.').max(300),
  kind: z.enum(QUESTION_KINDS).optional(),
  imageUrl: imageUrlSchema,
  audioSourceType: z.enum(['url', 'youtube', 'base64', 'upload']).optional(),
  audioUrl: audioUrlSchema,
  youtubeVideoId: optionalNonEmptyString
    .transform((value) => value === undefined ? undefined : normalizeYouTubeVideoId(value) ?? value)
    .optional(),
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
  pointsWeight: z.number().positive().default(1),
}).superRefine((question, context) => {
  const kind = questionKindOf(question);
  const answerless = kind === 'SLIDER' || kind === 'TEXT';
  if (answerless && question.options.length !== 0) {
    context.addIssue({ code: 'custom', path: ['options'], message: 'Slider and text questions have no answer options.' });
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
      message: 'Ordering, slider and text questions keep correctOptionIndex at 0.',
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
  questions: z.array(questionSchema).min(1, 'Add at least one question.'),
});
const pendingMediaUploadSchema = z.object({
  questionId: z.string().min(1),
  questionIndex: z.number().int().nonnegative(),
  expectedName: z.string().min(1),
});

export type Question = z.infer<typeof questionSchema>;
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
  lastAnswer?: number;
  lastAnswerText?: string;
  correctAnswers: number;
  reactionMs: number;
  roundScore?: number;
  roundReactionMs?: number;
  lastCorrect?: boolean;
};

export type Team = { id: string; name: string; color: string };
export type GameMode = 'SOLO' | 'TEAMS';
export type TeamAssignmentMode = 'AUTO' | 'MANUAL';
export type ScoringMode = 'FIXED' | 'DYNAMIC';
export type Phase = 'LOBBY' | 'QUESTION_ACTIVE' | 'ROUND_SUMMARY' | 'FINAL_PODIUM';
export type RoomSnapshot = {
  phase: Phase;
  quiz: Quiz;
  questionIndex: number;
  players: Player[];
  teams: Team[];
  teamMode: boolean;
  teamAssignment?: TeamAssignmentMode;
  scoringMode?: ScoringMode;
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
  /** One record per finished question, in play order. */
  history?: RoundRecord[];
};
/** What one Player did in one finished question; kept for the end-of-game results export. */
export type RoundPlayerResult = {
  playerId: string;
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
export type RoundRecord = { questionIndex: number; results: RoundPlayerResult[] };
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
export type PublicQuestion = Pick<Question, 'id' | 'text' | 'options' | 'timeLimit' | 'kind'> & { slider?: PublicSliderConfig };
export type PlayerUiPhase = 'LOBBY' | 'ANSWERING' | 'ANSWER_SENT' | 'ROUND_RESULT' | 'FINAL_PODIUM';
export type PlayerTeamInfo = {
  teamId: string;
  teamName: string;
  teamColor: string;
  teamScore?: number;
  teamRank?: number;
};
export type PlayerCurrentQuestion = {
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
export type PlayerRoomSnapshot = Omit<RoomSnapshot, 'quiz' | 'players' | 'correctOptionIndex'> & {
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
  lastRoundResult?: RoundResultSummary | null;
  finalPodium?: FinalPodium;
};
export type PlayerSnapshot = PlayerRoomSnapshot;
export type RoomConfig = {
  gameMode: GameMode;
  teams: Team[];
  teamAssignment: TeamAssignmentMode;
};
export type FinalStanding = {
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
export type ActiveQuestionTiming = {
  startTime: number;
  answerWindowStartTime?: number;
  timeLimit: number;
  audioClipActive: boolean;
};
export type HostState = {
  status: Phase;
  podiumReadyEmitted: boolean;
  roomConfig: RoomConfig;
  scoringMode: ScoringMode;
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
  totalScore: number;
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
  lastAnswer: z.number().int().optional(),
  lastAnswerText: z.string().max(TEXT_MAX_LENGTH).optional(),
  correctAnswers: z.number().int().nonnegative(),
  reactionMs: z.number().nonnegative(),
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
const roundRecordSchema = z.object({
  questionIndex: z.number().int().nonnegative(),
  results: z.array(z.object({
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
  audioClipPending: z.boolean().optional(),
  finalPodium: finalPodiumSchema.optional(),
  history: z.array(roundRecordSchema).optional(),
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
      kind: z.enum(QUESTION_KINDS).optional(),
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
    lastCorrect: z.boolean().optional(),
    roundScore: z.number().optional(),
    lastAnswer: z.number().int().optional(),
    lastAnswerText: z.string().max(TEXT_MAX_LENGTH).optional(),
  }),
  uiPhase: z.enum(['LOBBY', 'ANSWERING', 'ANSWER_SENT', 'ROUND_RESULT', 'FINAL_PODIUM']).optional(),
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

const demoQuestion = (id: string, text: string, options: string[], extra: Partial<Question> = {}): Question =>
  ({ id, text, options, correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioStartSec: 0, ...extra });

/** Demo quizzes hold exactly one question of every kind: choice, true/false, ordering, image, audio and video. */
export const demoQuiz: Quiz = {
  id: 'demo-koala',
  demoKey: 'koala',
  title: 'Koala quiz',
  description: 'A little quiz about Australia’s most famous marsupial.',
  questions: [
    demoQuestion('koala-q1', 'What do koalas mainly eat?', ['Eucalyptus leaves', 'Bamboo shoots', 'Tree bark', 'Acacia flowers']),
    demoQuestion('koala-q2', 'A koala is a marsupial.', ['True', 'False'], { kind: 'TRUE_FALSE' }),
    demoQuestion('koala-q3', 'Put a koala’s early life in order.', ['A tiny joey crawls into the pouch', 'The joey grows in the pouch for about six months', 'The joey rides on its mother’s back', 'The young koala lives on its own'], { kind: 'ORDERING' }),
    demoQuestion('koala-q4', 'Which animal is in the picture?', ['Koala', 'Panda', 'Sloth', 'Wombat'], { imageUrl: DEMO_KOALA_PNG }),
    demoQuestion('koala-q5', 'How many beeps do you hear?', ['3', '2', '4', '5'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_MP3, timeLimit: 15 }),
    demoQuestion('koala-q6', 'What colour is the screen at the end of the clip?', ['Red', 'Blue', 'Yellow', 'Green'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_WEBM, timeLimit: 15 }),
    demoQuestion('koala-q7', 'How many hours a day does a koala sleep?', [], { kind: 'SLIDER', slider: { min: 0, max: 24, step: 1, correct: 20, tolerance: 2 } }),
    demoQuestion('koala-q8', 'Which tree’s leaves do koalas eat?', [], { kind: 'TEXT', acceptedAnswers: ['Eucalyptus', 'Gum tree'] }),
  ],
};

export const demoQuizTwo: Quiz = {
  id: 'demo-beaver',
  demoKey: 'beaver',
  title: 'Beaver quiz',
  description: 'Discover the remarkable engineers of the animal kingdom.',
  questions: [
    demoQuestion('beaver-q1', 'What do beavers use to build dams?', ['Branches and mud', 'Sand and shells', 'Grass and feathers', 'Leaves and stones only']),
    demoQuestion('beaver-q2', 'A beaver’s front teeth never stop growing.', ['True', 'False'], { kind: 'TRUE_FALSE' }),
    demoQuestion('beaver-q3', 'Put the steps of building a dam in order.', ['Gnaw down trees', 'Drag branches to the stream', 'Pack the branches with mud', 'A pond forms behind the dam'], { kind: 'ORDERING' }),
    demoQuestion('beaver-q4', 'Which animal is in the picture?', ['Beaver', 'Otter', 'Hamster', 'Squirrel'], { imageUrl: DEMO_BEAVER_PNG }),
    demoQuestion('beaver-q5', 'How many beeps do you hear?', ['4', '3', '2', '5'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_MP3, timeLimit: 15 }),
    demoQuestion('beaver-q6', 'What colour is the screen at the end of the clip?', ['Green', 'Red', 'Blue', 'Yellow'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_WEBM, timeLimit: 15 }),
    demoQuestion('beaver-q7', 'For how many minutes can a beaver stay underwater?', [], { kind: 'SLIDER', slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 } }),
    demoQuestion('beaver-q8', 'What is a beaver’s home called?', [], { kind: 'TEXT', acceptedAnswers: ['Lodge'] }),
  ],
};

export function sanitizeNickname(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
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
  | 'audioEnd' | 'audioBoth' | 'youtube' | 'slider' | 'acceptedAnswers' | 'other';

function issueCode(path: PropertyKey[], message: string): QuizIssueCode {
  const [root, , field, sub] = path;
  if (root === 'title') return 'title';
  if (root !== 'questions') return 'other';
  if (path.length <= 2) return 'questionsMin';
  switch (field) {
    case 'text': return 'questionText';
    case 'imageUrl': return 'imageUrl';
    case 'options': return sub === undefined ? 'answerCount' : 'answerText';
    case 'correctOptionIndex': return 'correctAnswer';
    case 'slider': return 'slider';
    case 'acceptedAnswers': return 'acceptedAnswers';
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
    const code = issueCode(issue.path, issue.message);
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
  const { title, description, questions, icon, color } = quiz;
  return { title, description, questions, ...(icon ? { icon } : {}), ...(color ? { color } : {}) };
}

export function toPlayerSnapshot(snapshot: RoomSnapshot, token: string): PlayerRoomSnapshot | null {
  const rankedPlayers = rankPlayers(snapshot.players);
  const self = rankedPlayers.find((player) => player.token === token);
  if (!self) return null;
  const teamStanding = snapshot.teamMode
    ? rankTeams(snapshot.teams, rankedPlayers).find((standing) => standing.team.id === self.teamId)
    : undefined;
  const ownTeam = snapshot.teamMode ? snapshot.teams.find((team) => team.id === self.teamId) : undefined;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const audioClipDurationSec = question?.audioDurationSec ??
    (question?.audioEndSec !== undefined ? question.audioEndSec - question.audioStartSec : undefined);
  const uiPhase: PlayerUiPhase = snapshot.phase === 'LOBBY'
    ? 'LOBBY'
    : snapshot.phase === 'QUESTION_ACTIVE'
      ? self.lastAnswer === undefined ? 'ANSWERING' : 'ANSWER_SENT'
      : snapshot.phase === 'FINAL_PODIUM' ? 'FINAL_PODIUM' : 'ROUND_RESULT';
  const lastRoundResult: RoundResultSummary | null = snapshot.phase === 'LOBBY' ||
    snapshot.phase === 'QUESTION_ACTIVE' || self.lastCorrect === undefined
    ? null
    : {
      isCorrect: self.lastCorrect,
      scoreGained: self.roundScore ?? 0,
      currentScore: self.score,
      currentRank: self.rank ?? 0,
      correctAnswersCount: self.correctAnswers,
      totalQuestions: snapshot.quiz.questions.length,
      ...(self.lastCorrect && (self.roundReactionMs ?? 0) > 0 ? { answerTimeMs: self.roundReactionMs } : {}),
      ...(self.lastCorrect ? { speedBonus: speedBonusFor(self.roundScore ?? 0, snapshot.scoringMode ?? 'DYNAMIC', question?.pointsWeight ?? 1) } : {}),
      ...(teamStanding ? { teamScore: teamStanding.totalScore, teamRank: teamStanding.rank } : {}),
    };
  const players = rankedPlayers.map(({ token: _token, lastAnswer: _answer, lastAnswerText: _answerText, lastCorrect: _correct,
    roundScore: _roundScore, roundReactionMs: _reaction, ...player }) => player);
  const { id, title, description, questions } = snapshot.quiz;
  return {
    phase: snapshot.phase,
    quiz: {
      id,
      title,
      description,
      questions: questions.map((publicQuestion) => ({
        id: publicQuestion.id,
        text: publicQuestion.text,
        options: playerOptions(publicQuestion),
        timeLimit: publicQuestion.timeLimit,
        ...(publicQuestion.kind ? { kind: publicQuestion.kind } : {}),
        ...(publicQuestion.slider
          ? { slider: { min: publicQuestion.slider.min, max: publicQuestion.slider.max, step: publicQuestion.slider.step } }
          : {}),
      })),
    },
    questionIndex: snapshot.questionIndex,
    uiPhase,
    ...(snapshot.phase === 'QUESTION_ACTIVE' && snapshot.startTime !== undefined && question
      ? {
        currentQuestion: {
          questionIndex: snapshot.questionIndex,
          startTime: snapshot.startTime,
          timeLimit: question.timeLimit,
          optionsCount: questionSlotCount(question),
          audioClipActive: snapshot.audioClipActive,
          ...(audioClipDurationSec ? { audioClipDurationSec } : {}),
          ...(snapshot.answerWindowStartTime !== undefined
            ? { answerWindowStartTime: snapshot.answerWindowStartTime }
            : {}),
        },
      }
      : {}),
    ...(ownTeam ? {
      teamInfo: {
        teamId: ownTeam.id,
        teamName: ownTeam.name,
        teamColor: ownTeam.color,
        ...(teamStanding ? { teamScore: teamStanding.totalScore, teamRank: teamStanding.rank } : {}),
      },
      ...(teamStanding ? { teamScore: teamStanding.totalScore, teamRank: teamStanding.rank } : {}),
    } : {}),
    players,
    teams: snapshot.teams,
    teamMode: snapshot.teamMode,
    ...(snapshot.teamAssignment ? { teamAssignment: snapshot.teamAssignment } : {}),
    ...(snapshot.scoringMode ? { scoringMode: snapshot.scoringMode } : {}),
    ...(snapshot.endsAt !== undefined ? { endsAt: snapshot.endsAt } : {}),
    ...(snapshot.startTime !== undefined ? { startTime: snapshot.startTime } : {}),
    ...(snapshot.answerWindowStartTime !== undefined ? { answerWindowStartTime: snapshot.answerWindowStartTime } : {}),
    ...(snapshot.audioClipActive !== undefined ? { audioClipActive: snapshot.audioClipActive } : {}),
    ...(snapshot.clipPending !== undefined ? { clipPending: snapshot.clipPending } : {}),
    roundAnswers: snapshot.roundAnswers,
    podiumReadyEmitted: snapshot.podiumReadyEmitted,
    ...(snapshot.phase !== 'QUESTION_ACTIVE'
      ? {
        lastCorrectOption: snapshot.correctOptionIndex ?? null,
        lastCorrectText: question ? correctAnswerText(question) : null,
      }
      : {}),
    ...(snapshot.phase !== 'QUESTION_ACTIVE' ? { lastRoundResult } : {}),
    ...(snapshot.finalPodium ? { finalPodium: snapshot.finalPodium } : {}),
    self: {
      id: self.id,
      nickname: self.nickname,
      score: self.score,
      rank: self.rank,
      connected: self.connected,
      teamId: self.teamId,
      lastAnswer: self.lastAnswer,
      ...(self.lastAnswerText !== undefined ? { lastAnswerText: self.lastAnswerText } : {}),
      correctAnswers: self.correctAnswers,
      reactionMs: self.reactionMs,
      roundScore: self.roundScore,
      lastCorrect: self.lastCorrect,
    },
  };
}

export function applyFinalPodiumToPlayerSnapshot(
  snapshot: PlayerRoomSnapshot,
  finalPodium: FinalPodium,
): PlayerRoomSnapshot {
  const standingsById = new Map(finalPodium.finalStandings.map((standing) => [standing.playerId, standing]));
  const players = snapshot.players.map((player) => {
    const standing = standingsById.get(player.id);
    return standing
      ? {
        ...player,
        score: standing.score,
        rank: standing.rank,
        correctAnswers: standing.correctAnswersCount,
      }
      : player;
  });
  const selfStanding = standingsById.get(snapshot.self.id);
  const self = selfStanding
    ? {
      ...snapshot.self,
      score: selfStanding.score,
      rank: selfStanding.rank,
      correctAnswers: selfStanding.correctAnswersCount,
    }
    : snapshot.self;
  return {
    ...snapshot,
    phase: 'ROUND_SUMMARY',
    uiPhase: 'ROUND_RESULT',
    questionIndex: snapshot.quiz.questions.length - 1,
    endsAt: undefined,
    podiumReadyEmitted: true,
    players,
    self,
    finalPodium,
  };
}

export function removeRoomPlayer(snapshot: RoomSnapshot, playerId: string): RoomSnapshot {
  const departingPlayer = snapshot.players.find((player) => player.id === playerId);
  if (!departingPlayer) return snapshot;
  const preserveFinalStandings = snapshot.phase === 'FINAL_PODIUM' || Boolean(snapshot.finalPodium);
  const players = preserveFinalStandings
    ? snapshot.players.map((player) => player.id === playerId ? { ...player, connected: false } : player)
    : snapshot.players.filter((player) => player.id !== playerId);
  const answers = { ...snapshot.answers };
  if (!preserveFinalStandings) delete answers[departingPlayer.token];
  return {
    ...snapshot,
    players,
    answers,
    roundAnswers: countRoundAnswers(players, answers),
  };
}

export function countRoundAnswers(
  players: Array<Pick<Player, 'token'>>,
  answers: Record<string, RoundAnswerEntry> = {},
): number {
  return players.filter((player) => answers[player.token] !== undefined).length;
}

export function countConnectedPlayers(
  players: Array<Pick<Player, 'connected'>>,
): number {
  return players.filter((player) => player.connected).length;
}

export function countWaitingPlayers(
  players: Array<Pick<Player, 'connected' | 'lastAnswer'>>,
): number {
  return players.filter((player) => player.connected && player.lastAnswer === undefined).length;
}

export function toPersistedHostState(
  snapshot: RoomSnapshot,
  lastActiveTimestamp: number,
): HostStatePersistence {
  const players = snapshot.players.reduce<Record<string, Player>>((result, player) => {
    result[player.id] = player;
    return result;
  }, {});
  const teamStandings = rankTeams(snapshot.teams, snapshot.players).reduce<Record<string, TeamStanding>>(
    (result, standing) => {
      result[standing.team.id] = standing;
      return result;
    },
    {},
  );
  const currentQuestion = snapshot.quiz.questions[snapshot.questionIndex];
  const currentQuestionTiming = snapshot.phase === 'QUESTION_ACTIVE' && snapshot.startTime !== undefined && currentQuestion
    ? {
      startTime: snapshot.startTime,
      ...(snapshot.answerWindowStartTime !== undefined
        ? { answerWindowStartTime: snapshot.answerWindowStartTime }
        : {}),
      timeLimit: currentQuestion.timeLimit,
      audioClipActive: snapshot.audioClipActive === true,
    }
    : null;
  const hostState: HostState = {
    status: snapshot.phase,
    podiumReadyEmitted: snapshot.podiumReadyEmitted === true,
    roomConfig: {
      gameMode: snapshot.teamMode ? 'TEAMS' : 'SOLO',
      teams: snapshot.teams,
      teamAssignment: snapshot.teamAssignment ?? 'AUTO',
    },
    scoringMode: snapshot.scoringMode ?? 'DYNAMIC',
    quizData: toQuizPackage(snapshot.quiz),
    currentQuestionIndex: snapshot.questionIndex,
    players,
    roundAnswers: snapshot.answers ?? {},
    lastCorrectOption: snapshot.correctOptionIndex ?? null,
    currentQuestionTiming,
    ...(snapshot.teamMode ? { teamsState: teamStandings } : {}),
    lastActiveTimestamp,
  };
  return {
    hostState,
    quizId: snapshot.quiz.id,
    ...(snapshot.clipPending ? { audioClipPending: true } : {}),
    ...(snapshot.finalPodium ? { finalPodium: snapshot.finalPodium } : {}),
    ...(snapshot.history?.length ? { history: snapshot.history } : {}),
  };
}

export function roomSnapshotFromHostState(value: unknown): RoomSnapshot | null {
  const parsed = persistedHostSessionSchema.safeParse(value);
  if (!parsed.success) return null;
  const { hostState: state } = parsed.data;
  const validatedQuiz = validateQuiz({ ...state.quizData, id: parsed.data.quizId }).quiz;
  if (!validatedQuiz || state.currentQuestionIndex >= validatedQuiz.questions.length) return null;
  const players = Object.values(state.players);
  const timing = state.currentQuestionTiming;
  if (timing && timing.timeLimit !== validatedQuiz.questions[state.currentQuestionIndex].timeLimit) return null;
  const audioClipPending = parsed.data.audioClipPending === true;
  const endsAt = timing && !timing.audioClipActive && !audioClipPending
    ? (timing.answerWindowStartTime ?? timing.startTime) + timing.timeLimit * 1000
    : undefined;
  return {
    phase: state.status,
    quiz: validatedQuiz,
    questionIndex: state.currentQuestionIndex,
    players,
    teams: state.roomConfig.teams,
    teamMode: state.roomConfig.gameMode === 'TEAMS',
    teamAssignment: state.roomConfig.teamAssignment,
    scoringMode: state.scoringMode,
    ...(endsAt !== undefined ? { endsAt } : {}),
    ...(state.lastCorrectOption !== null ? { correctOptionIndex: state.lastCorrectOption } : {}),
    roundAnswers: countRoundAnswers(players, state.roundAnswers),
    podiumReadyEmitted: state.podiumReadyEmitted,
    ...(parsed.data.finalPodium ? { finalPodium: parsed.data.finalPodium } : {}),
    ...(timing ? {
      startTime: timing.startTime,
      ...(timing.answerWindowStartTime !== undefined
        ? { answerWindowStartTime: timing.answerWindowStartTime }
        : {}),
      audioClipActive: timing.audioClipActive,
    } : {}),
    ...(audioClipPending ? { clipPending: true } : {}),
    answers: state.roundAnswers,
    ...(parsed.data.history ? { history: parsed.data.history } : {}),
  };
}

export function scoreAnswer(
  isCorrect: boolean,
  elapsedMs: number,
  timeLimitSeconds: number,
  mode: ScoringMode = 'DYNAMIC',
  pointsWeight = 1,
  answeredDuringAudioClip = false,
): number {
  if (!isCorrect) return 0;
  if (mode === 'FIXED') return Math.round(DEFAULT_BASE_POINTS * pointsWeight);
  const timeRemaining = answeredDuringAudioClip
    ? timeLimitSeconds
    : Math.max(0, Math.min(timeLimitSeconds, timeLimitSeconds - elapsedMs / 1000));
  const score = Math.round(DEFAULT_BASE_POINTS * (0.5 + 0.5 * (timeRemaining / timeLimitSeconds)));
  return Math.round(score * pointsWeight);
}

/** Points above the guaranteed base that were earned purely for answering fast. */
export function speedBonusFor(pointsGained: number, mode: ScoringMode = 'DYNAMIC', pointsWeight = 1): number {
  if (mode === 'FIXED' || pointsGained <= 0) return 0;
  return Math.max(0, pointsGained - Math.round(Math.round(DEFAULT_BASE_POINTS * 0.5) * pointsWeight));
}

export type AnswerSubmissionRejection =
  | 'inactive-round'
  | 'stale-question'
  | 'answer-window-closed'
  | 'invalid-option';

export function getAnswerSubmissionRejection(input: {
  phase: Phase;
  questionIndex: number;
  submittedQuestionIndex: unknown;
  selectedOption: unknown;
  optionCount: number;
  now: number;
  endsAt?: number;
  audioClipActive?: boolean;
}): AnswerSubmissionRejection | null {
  if (input.phase !== 'QUESTION_ACTIVE') return 'inactive-round';
  if (input.submittedQuestionIndex !== input.questionIndex) return 'stale-question';
  const answerWindowOpen = input.endsAt === undefined
    ? input.audioClipActive === true
    : input.now <= input.endsAt;
  if (!answerWindowOpen) return 'answer-window-closed';
  if (typeof input.selectedOption !== 'number' ||
    !Number.isInteger(input.selectedOption) ||
    input.selectedOption < 0 ||
    input.selectedOption >= input.optionCount) return 'invalid-option';
  return null;
}

function normalizedName(value: string): string {
  return value.trim().toLowerCase();
}

function compareNames(left: string, right: string): number {
  const a = normalizedName(left);
  const b = normalizedName(right);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function rankPlayers<T extends Omit<Player, 'token'> & { token?: string }>(players: T[]): Array<T & { rank: number }> {
  const sorted = [...players].sort((a, b) =>
    b.score - a.score || compareNames(a.nickname, b.nickname));
  let rank = 0;
  let previousScore: number | undefined;
  return sorted.map((player, index) => {
    if (player.score !== previousScore) rank = index + 1;
    previousScore = player.score;
    return { ...player, rank };
  });
}

export function rankTeams(teams: Team[], players: Array<Pick<Player, 'teamId' | 'score'>>): TeamStanding[] {
  const standings = teams.map((team) => {
    const members = players.filter((player) => player.teamId === team.id);
    return {
      team,
      totalScore: members.reduce((total, player) => total + player.score, 0),
      membersCount: members.length,
      rank: 0,
    };
  }).sort((a, b) => b.totalScore - a.totalScore || compareNames(a.team.name, b.team.name));
  let rank = 0;
  let previousScore: number | undefined;
  return standings.map((standing, index) => {
    if (standing.totalScore !== previousScore) rank = index + 1;
    previousScore = standing.totalScore;
    return { ...standing, rank };
  });
}

export function selectMvp(players: Player[]): Player | null {
  if (!players.length || players.every((player) => player.score === 0)) return null;
  return [...players].sort((a, b) =>
    b.score - a.score || a.reactionMs - b.reactionMs || compareNames(a.nickname, b.nickname))[0] ?? null;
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
