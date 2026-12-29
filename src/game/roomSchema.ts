// Room state: players, teams, snapshots (Host and Player views), persisted Host session and their schemas.
import { z } from '../quiz/zod';
import { roomOptionsSchema, type RoomOptions } from './roomOptions';
import { QUIZ_LANGUAGES, type QuizLanguage } from '../quiz/translations';
import { ALL_QUESTION_KINDS, DELIVERIES, TEXT_MAX_LENGTH, answerCount, type PublicSliderConfig } from '../quiz/questionTypes';
import { YOUTUBE_CLIP_MODES, quizPackageSchema, type Question, type Quiz, type QuizPackage } from '../quiz/quizSchema';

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
  /** MAC of the physical button the Player holds. */
  button?: string;
  /** A Player who is only a button: no phone, added by a press in the lobby. */
  noPhone?: boolean;
  /** Left a finished game: kept for its results, not carried into the next one. */
  left?: boolean;
  lastAnswer?: number;
  lastAnswerText?: string;
  correctAnswers: number;
  reactionMs: number;
  roundScore?: number;
  roundReactionMs?: number;
  /** Points the Host gave (or took, when negative) by hand after the last scored question; part of `score`, not of `roundScore`. */
  roundBonus?: number;
  /** What this Player brought to their team: their points on each question divided by the teammates who played it. */
  teamPoints?: number;
  lastCorrect?: boolean;
  /** Lives left; 0 means out of the game. Absent in games without lives. */
  lives?: number;
  /** What somebody who left and came back had: given to them in place of a full set when the next question opens. */
  returningLives?: number;
  /** Random id of the phone, so that a new name does not bring new lives. Known to the Host only. */
  device?: string;
  /** Correct answers in a row, up to the last question this Player played. */
  streak?: number;
  /** Rank before the last scored question; absent until a question has been scored before it. */
  prevRank?: number;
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
export type BuzzAttempt = { attempt: number; playerId: string; claimedAt: number; verdict: 'correct' | 'wrong'; answer?: BuzzAnswer; /** When the buzzer was armed for this go. */ armedAt?: number };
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
  /** The buzzer opens only now, once the question has been read (Host clock); an earlier claim is a false start. */
  opensAt?: number;
  /** Players who buzzed in too early, and until when (Host clock) they cannot buzz. */
  falseStarts?: Record<string, number>;
  holder?: string;
  claimedAt?: number;
  /** When the Player who holds the floor should be done: a signal for a spoken answer, the limit for one the app judges. */
  answerBy?: number;
  /** Players who may not buzz in again after a wrong answer. */
  blocked: string[];
  /** The question's clock, stopped: what was left when the floor was taken, given back after a wrong answer. */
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
  /** The whole time `answerBy` was set from, so the bar on the phone shows the same share of it as the Host's. */
  answerMs?: number;
  /** What is left of the question's clock while the buzzer has stopped it. */
  pausedMs?: number;
  /** True when this Player may not buzz in during this attempt. */
  blocked: boolean;
  /** The buzzer is locked until the question has been read (Host clock). */
  opensAt?: number;
  /** This Player buzzed in too early and has to wait until then (Host clock). */
  lockedUntil?: number;
  /** Choice questions with `dropWrongTile`: the tiles earlier wrong answers took out for everybody. */
  dropped?: number[];
};
/** The lives kept for whoever left a game: a Player's own, or in a team game those of a team nobody is left in. */
export type DepartedLives = {
  nickname?: string;
  device?: string;
  teamId?: string;
  lives: number;
  /** While that question can still be cancelled or restored: the lives it would be then. */
  flip?: { question: number; lives: number };
  /** Who has taken the record over since: kept only to follow such a change. */
  back?: string;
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
  /** See `round/departedLives.ts`; never sent to Players. */
  departed?: DepartedLives[];
  playerLanguage?: PlayerLanguageMode;
  /** The language the Host chose for the quiz; only the Host needs it, to set the Room up again. */
  roomLanguage?: QuizLanguage;
  endsAt?: number;
  correctOptionIndex?: number;
  roundAnswers: number;
  podiumReadyEmitted?: boolean;
  finalPodium?: FinalPodium;
  startTime?: number;
  answerWindowStartTime?: number;
  audioClipActive?: boolean;
  clipPending?: boolean;
  /** How many times "Play again" was pressed: tells a phone that missed the lobby that a question number is a new question. */
  game?: number;
  /** Set while the Host has paused the open question: the Host clock time of the pause. `endsAt` keeps the unshifted end. */
  pausedAt?: number;
  answers?: Record<string, RoundAnswerEntry>;
  /** Present while a question with the buzzer delivery is open (and kept in the summary for the record). */
  buzz?: BuzzState;
  /** Single delivery: the Player (id) who answers the open question; the others wait. Kept in the summary. */
  target?: string;
  /** The Player (id) the last correct answerer picked to be asked next; used by the next question and then cleared. */
  nextTarget?: string;
  /** One record per finished question, in play order. */
  history?: RoundRecord[];
  /** What the last scored question was scored from, so the Host can correct its outcome; never sent to Players. */
  review?: RoundReview;
};
/** A Player's standing as it was before a question was scored. */
export type PlayerBefore = Pick<Player, 'score' | 'lives' | 'correctAnswers' | 'reactionMs' | 'streak' | 'rank' | 'prevRank' | 'teamPoints' | 'teamId'>;
export type RoundReview = {
  questionIndex: number;
  /** The question's timing as it was scored; a reloaded Host no longer has it otherwise. */
  scoredAt: number;
  startTime?: number;
  answerWindowStartTime?: number;
  endsAt?: number;
  /** Buzzer questions: every go as first judged, so a correction can be taken back. */
  attempts?: BuzzAttempt[];
  /** The Host cancelled the question: it counts for nothing. */
  voided?: boolean;
  /** Points the Host added or took by hand, by Player id; applied again every time the question is rescored. */
  adjustments?: Record<string, number>;
  before: Record<string, PlayerBefore>;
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
export type RoundRecord = {
  questionIndex: number;
  /** One Player at a time: who was asked. */
  target?: string;
  /** Cancelled by the Host: no results, left out of every statistic. */
  voided?: boolean;
  results: RoundPlayerResult[]; attempts?: BuzzAttempt[];
  /** Points the Host gave or took by hand after this question, by Player id (not part of the results' points). */
  adjustments?: Record<string, number>;
};
export type RoundAnswerEntry = {
  /** Missing for a spoken answer the Host judged without naming a tile. */
  selectedOption?: number;
  text?: string;
  timestamp: number;
  answeredDuringAudioClip: boolean;
  /** Said aloud by a Player without a phone: the Host's verdict. */
  aloud?: boolean;
  /** The Host's correction of what the app judged (a typo accepted, or a match taken back). */
  override?: boolean;
};
export type PublicPlayer = Omit<Player, 'token' | 'device' | 'returningLives' | 'left' | 'lastAnswer' | 'lastAnswerText' | 'lastCorrect' | 'roundScore' | 'roundReactionMs' | 'roundBonus'> & {
  lastAnswer?: number;
  lastAnswerText?: string;
  lastCorrect?: boolean;
  roundScore?: number;
  roundBonus?: number;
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
  /** The whole of the question's clock, as the Host's ring counts it. */
  clockSeconds: number;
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
export type PlayerRoomSnapshot = Omit<RoomSnapshot, 'quiz' | 'players' | 'correctOptionIndex' | 'options' | 'pendingJoins' | 'departed' | 'buzz' | 'target' | 'nextTarget' | 'review'> & {
  /** False when the Host hides the ranking after each question. */
  showRoundRanking?: boolean;
  /** True when the Host does not let Players change an answer once sent. */
  answerLocked?: boolean;
  /** True while the Room takes emoji reactions from this Player (lobby, round results and podium, unless the Host turned them off). */
  reactionsOpen?: boolean;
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
  /** The Host cancelled the question just played. */
  voided?: boolean;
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
  pausedAt?: number;
  finalPodium?: FinalPodium;
  history?: RoundRecord[];
};
export type TeamStanding = {
  team: Team;
  /** Sum of the members' points (informational). */
  totalScore: number;
  /** Per question the average of the members who played it, summed; the value teams are ranked and shown by. */
  score: number;
  membersCount: number;
  rank: number;
};

const playerStateSchema = z.object({
  id: z.string().check(z.minLength(1)),
  token: z.string().check(z.minLength(1)),
  nickname: z.string(),
  score: z.number(),
  rank: z.optional(z.int()),
  connected: z.boolean(),
  teamId: z.optional(z.string()),
  language: z.optional(z.enum(QUIZ_LANGUAGES)),
  button: z.optional(z.string().check(z.maxLength(17))),
  noPhone: z.optional(z.boolean()),
  left: z.optional(z.boolean()),
  lastAnswer: z.optional(z.int()),
  lastAnswerText: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH))),
  correctAnswers: z.int().check(z.nonnegative()),
  reactionMs: z.number().check(z.nonnegative()),
  lives: z.optional(z.int().check(z.nonnegative()).check(z.lte(5))),
  returningLives: z.optional(z.int().check(z.nonnegative()).check(z.lte(5))),
  device: z.optional(z.string().check(z.maxLength(64))),
  streak: z.optional(z.int().check(z.nonnegative())),
  prevRank: z.optional(z.int().check(z.positive())),
  roundScore: z.optional(z.number()),
  roundReactionMs: z.optional(z.number().check(z.nonnegative())),
  roundBonus: z.optional(z.number()),
  teamPoints: z.optional(z.number()),
  lastCorrect: z.optional(z.boolean()),
});
const teamSchema = z.object({ id: z.string().check(z.minLength(1)), name: z.string().check(z.minLength(1)), color: z.string().check(z.minLength(1)) });
const roundAnswerSchema = z.object({
  selectedOption: z.optional(z.int().check(z.nonnegative())),
  text: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH))),
  timestamp: z.number(),
  answeredDuringAudioClip: z.boolean(),
  aloud: z.optional(z.boolean()),
  override: z.optional(z.boolean()),
});
const teamStandingSchema = z.object({
  team: teamSchema,
  totalScore: z.number(),
  score: z._default(z.number(), 0),
  membersCount: z.int().check(z.nonnegative()),
  rank: z.int().check(z.positive()),
});
export const finalPodiumSchema = z.object({
  finalStandings: z.array(z.object({
    playerId: z.string(),
    nickname: z.string(),
    score: z.number(),
    rank: z.int(),
    correctAnswersCount: z.int(),
    totalQuestions: z.int(),
    teamId: z.optional(z.string()),
  })),
  teamStandings: z.optional(z.array(teamStandingSchema)),
  mvp: z.nullable(z.object({ playerId: z.string(), nickname: z.string() })),
});
const activeQuestionTimingSchema = z.object({
  startTime: z.number(),
  answerWindowStartTime: z.optional(z.number()),
  timeLimit: z.number().check(z.positive()),
  audioClipActive: z.boolean(),
  endsAt: z.optional(z.number()),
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
  playerLanguage: z.optional(z.enum(['OWN', 'ROOM'])),
  quizData: quizPackageSchema,
  currentQuestionIndex: z.int().check(z.nonnegative()),
  players: z.record(z.string(), playerStateSchema),
  roundAnswers: z.record(z.string(), roundAnswerSchema),
  lastCorrectOption: z.nullable(z.int().check(z.nonnegative())),
  currentQuestionTiming: z.nullable(activeQuestionTimingSchema),
  teamsState: z.optional(z.record(z.string(), teamStandingSchema)),
  lastActiveTimestamp: z.number(),
}).check(z.superRefine((state, context) => {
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
      if (answer.selectedOption !== undefined && answer.selectedOption >= answerCount(question)) {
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
}));
const buzzAttemptSchema = z.object({
  attempt: z.int().check(z.nonnegative()),
  playerId: z.string().check(z.minLength(1)),
  claimedAt: z.number(),
  verdict: z.enum(['correct', 'wrong']),
  answer: z.optional(z.object({ option: z.int().check(z.nonnegative()), text: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH))) })),
  armedAt: z.optional(z.number()),
});
const bidStateSchema = z.object({
  length: z.int().check(z.gte(1)).check(z.lte(3600)),
  endsAt: z.number(),
  best: z.optional(z.object({ playerId: z.string().check(z.minLength(1)), seconds: z.int().check(z.gte(1)).check(z.lte(3600)) })),
  done: z.optional(z.boolean()),
});
const buzzStateSchema = z.object({
  bid: z.optional(bidStateSchema),
  attempt: z.int().check(z.nonnegative()),
  step: z.enum(['ARMED', 'HELD']),
  armedAt: z.number(),
  opensAt: z.optional(z.number()),
  falseStarts: z.optional(z.record(z.string(), z.number())),
  holder: z.optional(z.string().check(z.minLength(1))),
  claimedAt: z.optional(z.number()),
  answerBy: z.optional(z.number()),
  blocked: z.array(z.string()),
  pausedMs: z.optional(z.number().check(z.nonnegative())),
  attempts: z.array(buzzAttemptSchema),
});
const roundRecordSchema = z.object({
  questionIndex: z.int().check(z.nonnegative()),
  target: z.optional(z.string().check(z.minLength(1))),
  voided: z.optional(z.boolean()),
  attempts: z.optional(z.array(buzzAttemptSchema)),
  adjustments: z.optional(z.record(z.string(), z.number())),
  results: z.array(z.object({
    buzzes: z.optional(z.int().check(z.nonnegative())),
    playerId: z.string().check(z.minLength(1)),
    answered: z.boolean(),
    selectedOption: z.optional(z.int().check(z.nonnegative())),
    text: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH))),
    correct: z.boolean(),
    elapsedMs: z.optional(z.number().check(z.nonnegative())),
    points: z.number(),
    speedBonus: z.number(),
    answeredDuringAudioClip: z.optional(z.boolean()),
  })),
});
const playerBeforeSchema = z.object({
  score: z.number(),
  lives: z.optional(z.int().check(z.nonnegative())),
  correctAnswers: z.int().check(z.nonnegative()),
  reactionMs: z.number().check(z.nonnegative()),
  streak: z.optional(z.int().check(z.nonnegative())),
  rank: z.optional(z.int()),
  prevRank: z.optional(z.int()),
  teamPoints: z.optional(z.number()),
  teamId: z.optional(z.string()),
});
const roundReviewSchema = z.object({
  questionIndex: z.int().check(z.nonnegative()),
  scoredAt: z.number(),
  startTime: z.optional(z.number()),
  answerWindowStartTime: z.optional(z.number()),
  endsAt: z.optional(z.number()),
  attempts: z.optional(z.array(buzzAttemptSchema)),
  voided: z.optional(z.boolean()),
  adjustments: z.optional(z.record(z.string(), z.number())),
  before: z.record(z.string(), playerBeforeSchema),
});
const hostStateExtrasSchema = z.object({
  quizId: z.string().check(z.minLength(1)),
  options: z.optional(roomOptionsSchema),
  roomLanguage: z.optional(z.enum(QUIZ_LANGUAGES)),
  audioClipPending: z.optional(z.boolean()),
  pausedAt: z.optional(z.number()),
  finalPodium: z.optional(finalPodiumSchema),
  history: z.optional(z.array(roundRecordSchema)),
  buzz: z.optional(buzzStateSchema),
  target: z.optional(z.string().check(z.minLength(1))),
  nextTarget: z.optional(z.string().check(z.minLength(1))),
  review: z.optional(roundReviewSchema),
  departed: z.optional(z.array(z.object({
    nickname: z.optional(z.string()),
    device: z.optional(z.string()),
    teamId: z.optional(z.string()),
    lives: z.int().check(z.nonnegative()).check(z.lte(5)),
    flip: z.optional(z.object({ question: z.int().check(z.nonnegative()), lives: z.int().check(z.nonnegative()).check(z.lte(5)) })),
    back: z.optional(z.string()),
  }))),
  game: z.optional(z.int().check(z.nonnegative())),
});
export const persistedHostSessionSchema = z.object({
  roomId: z.string(),
  roomKey: z.string(),
  /** The link the phone judge holds; kept so a Host reload does not turn that link invalid. */
  judgeToken: z.optional(z.string().check(z.minLength(1)).check(z.maxLength(100))),
  hostState: hostStateSchema,
  ...hostStateExtrasSchema.shape,
});

/** What a Player's phone may know about any Player, itself included. */
const publicPlayerShape = {
  id: z.string(),
  nickname: z.string(),
  score: z.number(),
  rank: z.optional(z.int()),
  connected: z.boolean(),
  teamId: z.optional(z.string()),
  correctAnswers: z.int(),
  reactionMs: z.number(),
  lives: z.optional(z.int().check(z.nonnegative()).check(z.lte(5))),
  streak: z.optional(z.int().check(z.nonnegative())),
  prevRank: z.optional(z.int().check(z.positive())),
  lastCorrect: z.optional(z.boolean()),
  teamPoints: z.optional(z.number()),
  roundScore: z.optional(z.number()),
  lastAnswer: z.optional(z.int()),
};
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
      timeLimit: z.int(),
      kind: z.optional(z.enum(ALL_QUESTION_KINDS)),
      youtubeMode: z.optional(z.enum(YOUTUBE_CLIP_MODES)),
      delivery: z.optional(z.enum(DELIVERIES)),
      slider: z.optional(z.object({ min: z.number(), max: z.number(), step: z.number().check(z.positive()), closeness: z.optional(z.boolean()) })),
    })),
  }),
  questionIndex: z.int().check(z.nonnegative()),
  players: z.array(z.object(publicPlayerShape)),
  self: z.object({
    ...publicPlayerShape,
    roundBonus: z.optional(z.number()),
    lastAnswerText: z.optional(z.string().check(z.maxLength(TEXT_MAX_LENGTH))),
  }),
  uiPhase: z.optional(z.enum(['LOBBY', 'ANSWERING', 'ANSWER_SENT', 'ROUND_RESULT', 'FINAL_PODIUM'])),
  single: z.optional(z.object({ targetId: z.string().check(z.minLength(1)), targetNickname: z.string().check(z.maxLength(60)) })),
  nominate: z.optional(z.object({
    choices: z.array(z.object({ id: z.string().check(z.minLength(1)), nickname: z.string().check(z.maxLength(60)), lives: z.int().check(z.nonnegative()).check(z.lte(5)) })).check(z.maxLength(60)),
    chosenId: z.optional(z.string().check(z.minLength(1))),
  })),
  buzz: z.optional(z.object({
    bid: z.optional(z.object({
      length: z.int().check(z.gte(1)).check(z.lte(3600)), endsAt: z.number(), done: z.boolean(),
      bestSeconds: z.optional(z.int().check(z.gte(1)).check(z.lte(3600))), bestNickname: z.optional(z.string().check(z.maxLength(60))), mine: z.optional(z.boolean()),
    })),
    attempt: z.int().check(z.nonnegative()),
    step: z.enum(['ARMED', 'HELD']),
    holderId: z.optional(z.string()),
    holderNickname: z.optional(z.string()),
    dropped: z.optional(z.array(z.int().check(z.nonnegative())).check(z.maxLength(10))),
    answerBy: z.optional(z.number()),
    answerMs: z.optional(z.number().check(z.positive())),
    pausedMs: z.optional(z.number().check(z.nonnegative())),
    blocked: z.boolean(),
    opensAt: z.optional(z.number()),
    lockedUntil: z.optional(z.number()),
  })),
  currentQuestion: z.optional(z.object({
    questionIndex: z.int().check(z.nonnegative()),
    startTime: z.number(),
    timeLimit: z.number().check(z.positive()),
    optionsCount: z.int().check(z.positive()),
    audioClipActive: z.optional(z.boolean()),
    audioClipDurationSec: z.optional(z.number().check(z.positive())),
    answerWindowStartTime: z.optional(z.number()),
    clockSeconds: z.number().check(z.positive()),
  })),
  teamInfo: z.optional(z.object({
    teamId: z.string(),
    teamName: z.string(),
    teamColor: z.string(),
    teamScore: z.optional(z.number()),
    teamRank: z.optional(z.int()),
  })),
  teamScore: z.optional(z.number()),
  teamRank: z.optional(z.int()),
  teams: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
  teamMode: z.boolean(),
  teamAssignment: z.optional(z.enum(['AUTO', 'MANUAL'])),
  scoringMode: z.optional(z.enum(['FIXED', 'DYNAMIC'])),
  showRoundRanking: z.optional(z.boolean()),
  answerLocked: z.optional(z.boolean()),
  reactionsOpen: z.optional(z.boolean()),
  endsAt: z.optional(z.number()),
  roundAnswers: z.int().check(z.nonnegative()),
  podiumReadyEmitted: z.optional(z.boolean()),
  game: z.optional(z.int().check(z.nonnegative())),
  lastCorrectOption: z.optional(z.nullable(z.int().check(z.nonnegative()))),
  lastCorrectText: z.optional(z.nullable(z.string())),
  voided: z.optional(z.boolean()),
  lastRoundResult: z.optional(z.nullable(z.object({
    isCorrect: z.boolean(),
    scoreGained: z.number(),
    currentScore: z.number(),
    currentRank: z.int(),
    correctAnswersCount: z.int(),
    totalQuestions: z.int(),
    answerTimeMs: z.optional(z.number().check(z.nonnegative())),
    speedBonus: z.optional(z.number().check(z.nonnegative())),
    teamScore: z.optional(z.number()),
    teamRank: z.optional(z.int()),
  }))),
  startTime: z.optional(z.number()),
  answerWindowStartTime: z.optional(z.number()),
  audioClipActive: z.optional(z.boolean()),
  clipPending: z.optional(z.boolean()),
  pausedAt: z.optional(z.number()),
  finalPodium: z.optional(finalPodiumSchema),
}).check(z.superRefine((snapshot, context) => {
  if (snapshot.questionIndex >= snapshot.quiz.questions.length) {
    context.addIssue({ code: 'custom', path: ['questionIndex'], message: 'Question index is outside the quiz.' });
  }
  if (!snapshot.players.some((player) => player.id === snapshot.self.id)) {
    context.addIssue({ code: 'custom', path: ['self'], message: 'The current player is missing from the snapshot.' });
  }
}));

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

