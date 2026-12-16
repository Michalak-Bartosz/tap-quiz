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
  /** The link the phone judge holds; kept so a Host reload does not turn that link invalid. */
  judgeToken: z.string().min(1).max(100).optional(),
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

