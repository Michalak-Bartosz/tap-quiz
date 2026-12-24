import { reactionsOpen } from './reactions';
import {
  persistedHostSessionSchema,
  toQuizPackage,
  validateQuiz,
  type BuzzState,
  type FinalPodium,
  type HostState,
  type HostStatePersistence,
  type Player,
  type PlayerRoomSnapshot,
  type PlayerUiPhase,
  type PublicBuzz,
  type Quiz,
  type RoomSnapshot,
  type RoundAnswerEntry,
  type RoundResultSummary,
  type TeamStanding,
} from '../domain';
import { correctAnswerText, playerOptions, questionSlotCount } from '../quiz/questionTypes';
import { hasLives, isAlive, nominationChoices, withStartingLives } from '../round/lives';
import { deliveryAt, mayNominate } from '../round/rules';
import { rankPlayers, rankTeams, speedBonusFor } from './scoring';
import { localizeQuiz, resolveQuizLanguage } from '../quiz/translations';

/** The quiz in the language a Player sees it: their own when translated and allowed, else the Room's. */
export function quizForPlayer(snapshot: Pick<RoomSnapshot, 'quiz' | 'playerLanguage'>, player: Pick<Player, 'language'>): Quiz {
  if (snapshot.playerLanguage === 'ROOM' || !player.language) return snapshot.quiz;
  return localizeQuiz(snapshot.quiz, resolveQuizLanguage(snapshot.quiz, player.language));
}

/** What a Player is told about the buzzer: who holds the floor and whether they themselves are shut out. */
function publicBuzz(buzz: BuzzState, players: Player[], selfId: string, dropWrongTile: boolean, out = false): PublicBuzz {
  const holder = buzz.holder ? players.find((person) => person.id === buzz.holder) : undefined;
  const bidder = buzz.bid?.best ? players.find((person) => person.id === buzz.bid?.best?.playerId) : undefined;
  return {
    ...(buzz.bid ? { bid: {
      length: buzz.bid.length, endsAt: buzz.bid.endsAt, done: buzz.bid.done === true,
      ...(buzz.bid.best ? { bestSeconds: buzz.bid.best.seconds, ...(bidder ? { bestNickname: bidder.nickname } : {}), ...(buzz.bid.best.playerId === selfId ? { mine: true } : {}) } : {}),
    } } : {}),
    attempt: buzz.attempt,
    step: buzz.step,
    ...(holder ? { holderId: holder.id, holderNickname: holder.nickname } : {}),
    ...(buzz.step === 'HELD' && buzz.answerBy !== undefined ? { answerBy: buzz.answerBy } : {}),
    ...(buzz.pausedMs !== undefined ? { pausedMs: buzz.pausedMs } : {}),
    blocked: out || buzz.blocked.includes(selfId),
    ...(buzz.opensAt !== undefined ? { opensAt: buzz.opensAt } : {}),
    ...(buzz.falseStarts?.[selfId] !== undefined ? { lockedUntil: buzz.falseStarts[selfId] } : {}),
    // Which tiles were wrong is public once it has been judged: everyone sees the tile go.
    ...(dropWrongTile ? { dropped: buzz.attempts.filter((attempt) => attempt.verdict === 'wrong' && attempt.answer).map((attempt) => attempt.answer!.option) } : {}),
  };
}

export function toPlayerSnapshot(roomSnapshot: RoomSnapshot, token: string): PlayerRoomSnapshot | null {
  const rankedPlayers = rankPlayers(roomSnapshot.players);
  const self = rankedPlayers.find((player) => player.token === token);
  if (!self) return null;
  const snapshot = { ...roomSnapshot, quiz: quizForPlayer(roomSnapshot, self) };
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
      ...(self.lastCorrect ? { speedBonus: roundSpeedBonus(snapshot, self) } : {}),
      ...(teamStanding ? { teamScore: teamStanding.score, teamRank: teamStanding.rank } : {}),
    };
  const players = rankedPlayers.map(({ token: _token, lastAnswer: _answer, lastAnswerText: _answerText, lastCorrect: _correct,
    roundScore: _roundScore, roundReactionMs: _reaction, roundBonus: _bonus, button: _button, noPhone: _noPhone, left: _left,
    device: _device, returningLives: _returning, ...player }) => player);
  const { id, title, description, questions } = snapshot.quiz;
  return {
    phase: snapshot.phase,
    quiz: {
      id,
      title,
      description,
      questions: questions.map((publicQuestion, questionNumber) => ({
        id: publicQuestion.id,
        text: publicQuestion.text,
        options: playerOptions(publicQuestion),
        timeLimit: publicQuestion.timeLimit,
        ...(publicQuestion.kind ? { kind: publicQuestion.kind } : {}),
        ...(publicQuestion.youtubeMode && publicQuestion.youtubeMode !== 'both' ? { youtubeMode: publicQuestion.youtubeMode } : {}),
        // How it is answered is the Room's rules over the author's choice.
        ...(deliveryAt(snapshot, questionNumber) !== 'all' ? { delivery: deliveryAt(snapshot, questionNumber) } : {}),
        ...(publicQuestion.slider
          ? { slider: { min: publicQuestion.slider.min, max: publicQuestion.slider.max, step: publicQuestion.slider.step, ...(publicQuestion.slider.closeRange ? { closeness: true } : {}) } }
          : {}),
      })),
    },
    questionIndex: snapshot.questionIndex,
    ...(snapshot.game ? { game: snapshot.game } : {}),
    uiPhase,
    ...(snapshot.target && (snapshot.phase === 'QUESTION_ACTIVE' || snapshot.phase === 'ROUND_SUMMARY')
      ? (() => {
        const target = snapshot.players.find((person) => person.id === snapshot.target);
        return target ? { single: { targetId: target.id, targetNickname: target.nickname } } : {};
      })()
      : {}),
    ...(mayNominate(snapshot, self.id)
      ? { nominate: { choices: nominationChoices(withStartingLives(snapshot.players, snapshot.options?.lives ?? 0), self.id).map((person) => ({ id: person.id, nickname: person.nickname, lives: person.lives ?? 0 })), ...(snapshot.nextTarget ? { chosenId: snapshot.nextTarget } : {}) } }
      : {}),
    ...(snapshot.phase === 'QUESTION_ACTIVE' && snapshot.buzz ? { buzz: publicBuzz(snapshot.buzz, snapshot.players, self.id, question?.buzzer?.dropWrongTile === true, hasLives(snapshot) && !isAlive(self)) } : {}),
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
        ...(teamStanding ? { teamScore: teamStanding.score, teamRank: teamStanding.rank } : {}),
      },
      ...(teamStanding ? { teamScore: teamStanding.score, teamRank: teamStanding.rank } : {}),
    } : {}),
    players,
    teams: snapshot.teams,
    teamMode: snapshot.teamMode,
    ...(snapshot.teamAssignment ? { teamAssignment: snapshot.teamAssignment } : {}),
    ...(snapshot.scoringMode ? { scoringMode: snapshot.scoringMode } : {}),
    ...(snapshot.options?.lockAnswerAfterFirstChoice ? { answerLocked: true } : {}),
    ...(reactionsOpen(snapshot) ? { reactionsOpen: true } : {}),
    ...(snapshot.options?.showRoundRanking === false ? { showRoundRanking: false } : {}),
    ...(snapshot.endsAt !== undefined ? { endsAt: snapshot.endsAt } : {}),
    ...(snapshot.startTime !== undefined ? { startTime: snapshot.startTime } : {}),
    ...(snapshot.answerWindowStartTime !== undefined ? { answerWindowStartTime: snapshot.answerWindowStartTime } : {}),
    ...(snapshot.audioClipActive !== undefined ? { audioClipActive: snapshot.audioClipActive } : {}),
    ...(snapshot.clipPending !== undefined ? { clipPending: snapshot.clipPending } : {}),
    ...(snapshot.pausedAt !== undefined ? { pausedAt: snapshot.pausedAt } : {}),
    roundAnswers: snapshot.roundAnswers,
    podiumReadyEmitted: snapshot.podiumReadyEmitted,
    // Only once a round is over: in the lobby this would already hand out the answer to the first question.
    ...(snapshot.phase === 'ROUND_SUMMARY' || snapshot.phase === 'FINAL_PODIUM'
      ? {
        lastCorrectOption: snapshot.correctOptionIndex ?? null,
        lastCorrectText: question ? correctAnswerText(question) : null,
      }
      : {}),
    ...(snapshot.phase !== 'QUESTION_ACTIVE' ? { lastRoundResult } : {}),
    ...(snapshot.phase === 'ROUND_SUMMARY' && snapshot.review?.voided && snapshot.review.questionIndex === snapshot.questionIndex ? { voided: true } : {}),
    ...(snapshot.finalPodium ? { finalPodium: snapshot.finalPodium } : {}),
    self: {
      id: self.id,
      nickname: self.nickname,
      score: self.score,
      rank: self.rank,
      connected: self.connected,
      teamId: self.teamId,
      lastAnswer: self.lastAnswer,
      ...(self.lives !== undefined ? { lives: self.lives } : {}),
      ...(self.streak !== undefined ? { streak: self.streak } : {}),
      ...(self.prevRank !== undefined ? { prevRank: self.prevRank } : {}),
      ...(self.lastAnswerText !== undefined ? { lastAnswerText: self.lastAnswerText } : {}),
      correctAnswers: self.correctAnswers,
      reactionMs: self.reactionMs,
      roundScore: self.roundScore,
      roundBonus: self.roundBonus,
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
    ? snapshot.players.map((player) => player.id === playerId ? { ...player, connected: false, left: true } : player)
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

/** Points of the scored round that came from answering fast; a buzzer question pays a flat share, so it has none. */
export function roundSpeedBonus(snapshot: Pick<RoomSnapshot, 'buzz' | 'scoringMode' | 'quiz' | 'questionIndex'>, person: Pick<Player, 'roundScore'>): number {
  if (snapshot.buzz) return 0;
  return speedBonusFor(person.roundScore ?? 0, snapshot.scoringMode ?? 'DYNAMIC', snapshot.quiz.questions[snapshot.questionIndex]?.pointsWeight ?? 1);
}

export function countRoundAnswers(
  players: Array<Pick<Player, 'token'>>,
  answers: Record<string, RoundAnswerEntry> = {},
): number {
  return players.filter((player) => answers[player.token] !== undefined).length;
}

/**
 * True when the open question can end early: every Player who is connected has answered. Disconnected
 * Players are not waited for (they may rejoin and answer while time remains, but never hold the game up).
 * Never true with nobody connected, while an audio clip is still playing, or if the Host turned it off.
 */
export function everyActivePlayerAnswered(snapshot: Pick<RoomSnapshot, 'phase' | 'players' | 'answers' | 'options' | 'audioClipActive' | 'clipPending'> & { target?: string }): boolean {
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.options?.autoEndWhenAllAnswered === false) return false;
  if (snapshot.audioClipActive || snapshot.clipPending) return false;
  // One picked Player answers: the question is done when they have.
  if (snapshot.target) {
    const target = snapshot.players.find((player) => player.id === snapshot.target);
    return Boolean(target?.connected && snapshot.answers?.[target.token] !== undefined);
  }
  // A Player who is only a button cannot send an answer from a phone, so nobody waits for one.
  const active = snapshot.players.filter((player) => player.connected && !player.noPhone && isAlive(player));
  return active.length > 0 && active.every((player) => snapshot.answers?.[player.token] !== undefined);
}

/** Pause between the last answer and closing the question, so a Player can still change their mind. */
export const AUTO_END_DELAY_MS = 1800;

/**
 * How long to wait before auto-ending a question. Never longer than the time left, so the pause can only
 * bring the end closer and never pushes it past `endsAt`; the question's own timer is untouched.
 */
export function autoEndDelayMs(now: number, endsAt: number | undefined, delayMs = AUTO_END_DELAY_MS): number {
  if (endsAt === undefined) return delayMs;
  return Math.max(0, Math.min(delayMs, endsAt - now));
}

export function countConnectedPlayers(
  players: Array<Pick<Player, 'connected'>>,
): number {
  return players.filter((player) => player.connected).length;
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
      ...(snapshot.endsAt !== undefined ? { endsAt: snapshot.endsAt } : {}),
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
    ...(snapshot.playerLanguage ? { playerLanguage: snapshot.playerLanguage } : {}),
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
    ...(snapshot.options ? { options: snapshot.options } : {}),
    ...(snapshot.clipPending ? { audioClipPending: true } : {}),
    ...(snapshot.pausedAt !== undefined && snapshot.phase === 'QUESTION_ACTIVE' ? { pausedAt: snapshot.pausedAt } : {}),
    ...(snapshot.finalPodium ? { finalPodium: snapshot.finalPodium } : {}),
    ...(snapshot.history?.length ? { history: snapshot.history } : {}),
    ...(snapshot.buzz ? { buzz: snapshot.buzz } : {}),
    ...(snapshot.target ? { target: snapshot.target } : {}),
    ...(snapshot.nextTarget ? { nextTarget: snapshot.nextTarget } : {}),
    ...(snapshot.review ? { review: snapshot.review } : {}),
    ...(snapshot.departed?.length ? { departed: snapshot.departed } : {}),
    ...(snapshot.game ? { game: snapshot.game } : {}),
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
    ? timing.endsAt ?? (timing.answerWindowStartTime ?? timing.startTime) + timing.timeLimit * 1000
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
    ...(parsed.data.options ? { options: parsed.data.options } : {}),
    ...(state.playerLanguage ? { playerLanguage: state.playerLanguage } : {}),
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
    ...(parsed.data.pausedAt !== undefined && state.status === 'QUESTION_ACTIVE' ? { pausedAt: parsed.data.pausedAt } : {}),
    answers: state.roundAnswers,
    ...(parsed.data.history ? { history: parsed.data.history } : {}),
    ...(parsed.data.buzz ? { buzz: parsed.data.buzz } : {}),
    ...(parsed.data.target ? { target: parsed.data.target } : {}),
    ...(parsed.data.nextTarget ? { nextTarget: parsed.data.nextTarget } : {}),
    ...(parsed.data.review ? { review: parsed.data.review } : {}),
    ...(parsed.data.departed ? { departed: parsed.data.departed } : {}),
    ...(parsed.data.game ? { game: parsed.data.game } : {}),
  };
}
