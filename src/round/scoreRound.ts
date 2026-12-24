/**
 * Scoring of one finished question, as a pure function: the Room as it stood when the question closed goes in, the
 * Room in its round-summary state comes out. No React, no network and no clock besides the `now` it is given, so the
 * rules (points, ranking, tie-breaks, final podium, history record) can be tested without a Host.
 */
import { buildRoundRecord } from '../game/gameResults';
import {
  answerCredit,
  correctAnswerCode,
  correctAnswerText,
  rankPlayers,
  rankTeams,
  scoreAnswer,
  selectMvp,
  withAllAcceptedAnswers,
  withTeamPoints,
  wrongAnswerPenalty,
  type BuzzAttempt,
  type FinalPodium,
  type PlayerBefore,
  type Question,
  type RoomSnapshot,
  type RoundRecord,
} from '../domain';
import { scoringLimitSeconds } from '../media/clipAnswerWindow';
import { countRoundAnswers } from '../game/roomSnapshots';
import { bidMultiplier, winningAttempt } from './buzzRound';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { hasLives, isAlive, isGameOver, shareTeamLives, withStartingLives } from './lives';

/** A flat share of the base for an answer the Host judged: on the buzzer, or said aloud. No speed bonus: the Host's click is not the Player's reaction. */
const JUDGED_BASE_POINTS = 1000;

export type ScoredRound = {
  question: Question;
  /** The correct answer code in Player coordinates, for the reveal. */
  correctOptionIndex: number;
  /** The correct answer as text (slider value, first accepted text), or null for choice kinds. */
  correctText: string | null;
  /** Present only after the last question. */
  finalPodium?: FinalPodium;
  /** The Room in its ROUND_SUMMARY state, players scored and ranked, history extended. */
  next: RoomSnapshot;
};

/**
 * Scores the open question of `snapshot` (phase QUESTION_ACTIVE) at time `now`. A `voided` question counts for nothing:
 * nobody gains or loses points, lives or their streak, and it stays out of the statistics. `over` says that the game has
 * nothing left to play whatever the scores: a correction of the last result, after the other side has left.
 */
export function scoreRound(snapshot: RoomSnapshot, now: number, { voided = false, adjustments = {}, over = false }: { voided?: boolean; adjustments?: Record<string, number>; over?: boolean } = {}): ScoredRound {
  const questionIndex = snapshot.questionIndex;
  const question = snapshot.quiz.questions[questionIndex];
  const correctOptionIndex = correctAnswerCode(question);
  const correctText = correctAnswerText(question);
  const lastQuestion = questionIndex === snapshot.quiz.questions.length - 1;
  const withLives = hasLives(snapshot);
  const answers = snapshot.answers ?? {};
  const scoringLimit = scoringLimitSeconds({
    question,
    answerWindowStartTime: snapshot.answerWindowStartTime,
    endsAt: snapshot.endsAt,
    now,
  });
  const windowStart = snapshot.answerWindowStartTime ?? snapshot.startTime;
  const buzz = snapshot.buzz;
  // A wrong answer takes a share of the question's base points: the question's own, else the Room's (on the buzzer it has its own rule).
  const roomPenalty = buzz ? snapshot.options?.buzzerPenalty ?? DEFAULT_ROOM_OPTIONS.buzzerPenalty : snapshot.options?.wrongPenalty ?? 0;
  const penaltyShare = question.buzzer?.wrongPenalty ?? roomPenalty;
  const winner = winningAttempt(buzz);
  // Whoever joined while this question was open has no lives yet: they get them now, and not having answered costs them none.
  const roster = withLives ? withStartingLives(snapshot.players, snapshot.options?.lives ?? 0) : snapshot.players;
  const justArrived = new Set(withLives ? snapshot.players.filter((person) => person.lives === undefined && person.id !== snapshot.target &&
    !answers[person.token] && !buzz?.attempts.some((attempt) => attempt.playerId === person.id)).map((person) => person.id) : []);
  const playedPlayers = roster.map((person) => {
    if (voided || justArrived.has(person.id)) return { ...person, roundScore: 0, roundReactionMs: 0, lastCorrect: undefined };
    // Single delivery: the others did not play this question, so nothing changes for them (and nothing is counted as a miss).
    if (snapshot.target && person.id !== snapshot.target) {
      return { ...person, roundScore: 0, roundReactionMs: 0, lastCorrect: undefined };
    }
    // With lives, Players already out did not play.
    if (withLives && !isAlive(person)) return { ...person, roundScore: 0, roundReactionMs: 0, lastCorrect: undefined };
    // A question everybody answers on their phone passes by a Player who is only a button.
    if (!buzz && !snapshot.target && person.noPhone) return { ...person, roundScore: 0, roundReactionMs: 0, lastCorrect: undefined };
    if (buzz) {
      // Buzzer: the Host's verdicts decide. The winner scores the base, every wrong answer costs a share of it (never below zero).
      const mine = buzz.attempts.filter((attempt) => attempt.playerId === person.id);
      const wins = winner?.playerId === person.id;
      // The answer that won the auction is worth more, right or wrong, the fewer seconds of the clip were bid.
      const best = buzz.bid?.best;
      const stake = (attempt: BuzzAttempt) => buzz.bid && best && attempt.attempt === 0 && attempt.playerId === best.playerId ? bidMultiplier(buzz.bid.length, best.seconds) : 1;
      const base = wins ? Math.round(JUDGED_BASE_POINTS * question.pointsWeight * stake(winner)) : 0;
      const penalty = mine.filter((attempt) => attempt.verdict === 'wrong')
        .reduce((sum, attempt) => sum + Math.round(wrongAnswerPenalty(question.pointsWeight, penaltyShare) * stake(attempt)), 0);
      const gained = Math.max(-person.score, base - penalty);
      const reactionMs = wins ? Math.max(0, winner.claimedAt - (winner.armedAt ?? buzz.armedAt)) : 0;
      return {
        ...person,
        score: person.score + gained,
        // With lives, every wrong answer on the buzzer costs a life; not buzzing costs nothing.
        ...(withLives ? { lives: Math.max(0, (person.lives ?? 0) - mine.filter((attempt) => attempt.verdict === 'wrong').length) } : {}),
        correctAnswers: person.correctAnswers + Number(wins),
        reactionMs: person.reactionMs + reactionMs,
        roundScore: gained,
        roundReactionMs: reactionMs,
        // Whoever never took the floor did not miss: the round simply went to somebody else.
        lastCorrect: mine.length > 0 ? wins : undefined,
      };
    }
    const answer = answers[person.token];
    // What the answer earns of the question's points: 1 when correct, a share for a near miss on a slider that pays for closeness.
    // The Host's correction, or their verdict on an answer said aloud, is all or nothing.
    const verdict = answer?.override ?? answer?.aloud;
    const credit = verdict !== undefined ? Number(verdict) : answer?.selectedOption !== undefined
      ? answerCredit(withAllAcceptedAnswers(snapshot.quiz, question), answer.selectedOption, answer.text)
      : 0;
    const isCorrect = credit === 1;
    const reactionMs = answer && isCorrect && !answer.answeredDuringAudioClip
      ? Math.max(0, answer.timestamp - (windowStart ?? answer.timestamp))
      : 0;
    const elapsedMs = answer
      ? Math.max(0, answer.timestamp - (windowStart ?? answer.timestamp))
      : 0;
    const pointsGained = answer
      ? answer.aloud !== undefined ? (isCorrect ? Math.round(JUDGED_BASE_POINTS * question.pointsWeight) : 0) : scoreAnswer(
        credit,
        elapsedMs,
        scoringLimit,
        snapshot.scoringMode ?? 'DYNAMIC',
        question.pointsWeight,
        answer.answeredDuringAudioClip,
      )
      : 0;
    // A near miss that earned something is not also penalised.
    const wrongCost = answer && !isCorrect && pointsGained === 0 ? Math.min(person.score, wrongAnswerPenalty(question.pointsWeight, penaltyShare)) : 0;
    return {
      ...person,
      score: person.score + pointsGained - wrongCost,
      // With lives, a wrong answer, or none, costs a life.
      ...(withLives ? { lives: isCorrect ? person.lives : Math.max(0, (person.lives ?? 0) - 1) } : {}),
      correctAnswers: person.correctAnswers + Number(isCorrect),
      reactionMs: person.reactionMs + reactionMs,
      roundScore: pointsGained - wrongCost,
      roundReactionMs: reactionMs,
      lastCorrect: isCorrect,
    };
  });
  // Teams play on shared lives.
  const livesShared = withLives && snapshot.teamMode ? shareTeamLives(roster, playedPlayers, buzz ? 'any' : 'majority') : playedPlayers;
  // A streak counts correct answers in a row; a question a Player did not play leaves it as it was.
  const streakPlayers = withTeamPoints(livesShared).map((person) => person.lastCorrect === undefined ? person
    : { ...person, streak: person.lastCorrect ? (person.streak ?? 0) + 1 : 0 });
  // The Host's own points come on top, whatever the question was worth: nobody drops below zero, a team gets them in full.
  const applied: Record<string, number> = {};
  const scoredPlayers = streakPlayers.map((person) => {
    const points = Math.max(-person.score, adjustments[person.id] ?? 0);
    if (points) applied[person.id] = points;
    return {
      ...person,
      roundBonus: points || undefined,
      score: person.score + points,
      ...(points && person.teamId ? { teamPoints: (person.teamPoints ?? 0) + points } : {}),
    };
  });
  // A game ends early when one Player is left (with lives) or somebody reaches the target score, however many questions remain.
  const target = snapshot.options?.targetScore ?? 0;
  const isFinalQuestion = over || lastQuestion || (withLives && isGameOver(scoredPlayers, snapshot.teamMode)) || (target > 0 && scoredPlayers.some((person) => person.score >= target));
  // Where each Player stood before this question, to show who moved; the first question has no earlier ranking.
  const rankBefore = new Map(snapshot.players.map((person) => [person.id, person.rank]));
  const rankedPlayers = rankPlayers(scoredPlayers).map((person) => {
    const before = questionIndex > 0 ? rankBefore.get(person.id) : undefined;
    return { ...person, ...(before !== undefined ? { prevRank: before } : { prevRank: undefined }) };
  });
  const participants = rankedPlayers.filter((person) => (snapshot.target ? person.id === snapshot.target : Boolean(buzz) || !person.noPhone)
    && (!withLives || isAlive(roster.find((before) => before.id === person.id) ?? person)));
  const record: RoundRecord =
    voided
      ? { questionIndex, voided: true, results: [] }
      : buzz
      ? buzzerRoundRecord(questionIndex, participants, buzz.attempts)
      : {
        ...buildRoundRecord({
          questionIndex, question, players: participants, answers,
          answerWindowStart: windowStart,
          scoringMode: snapshot.scoringMode ?? 'DYNAMIC',
        }),
        ...(snapshot.target ? { target: snapshot.target } : {}),
      };
  const history: RoundRecord[] = [
    ...(snapshot.history ?? []).filter((earlier) => earlier.questionIndex !== questionIndex),
    { ...record, ...(Object.keys(applied).length ? { adjustments: applied } : {}) },
  ];
  const finalPodium: FinalPodium | undefined = isFinalQuestion ? {
    finalStandings: rankedPlayers.map((person) => ({
      playerId: person.id,
      nickname: person.nickname,
      score: person.score,
      rank: person.rank,
      correctAnswersCount: person.correctAnswers,
      // Only the questions this Player could answer: a game can end early, and one Player at a time means a few each.
      totalQuestions: history.filter((record) => record.results.some((result) => result.playerId === person.id)).length,
      ...(person.teamId ? { teamId: person.teamId } : {}),
    })),
    ...(snapshot.teamMode ? { teamStandings: rankTeams(snapshot.teams, scoredPlayers) } : {}),
    mvp: snapshot.teamMode
      ? (() => {
        const winner = selectMvp(scoredPlayers);
        return winner ? { playerId: winner.id, nickname: winner.nickname } : null;
      })()
      : null,
  } : undefined;
  const next: RoomSnapshot = {
    ...snapshot,
    phase: 'ROUND_SUMMARY',
    endsAt: undefined,
    pausedAt: undefined,
    correctOptionIndex,
    podiumReadyEmitted: isFinalQuestion,
    roundAnswers: countRoundAnswers(snapshot.players, answers),
    ...(finalPodium ? { finalPodium } : {}),
    history,
    players: rankedPlayers,
    review: {
      questionIndex,
      scoredAt: now,
      ...(snapshot.startTime !== undefined ? { startTime: snapshot.startTime } : {}),
      ...(snapshot.answerWindowStartTime !== undefined ? { answerWindowStartTime: snapshot.answerWindowStartTime } : {}),
      ...(snapshot.endsAt !== undefined ? { endsAt: snapshot.endsAt } : {}),
      ...(buzz ? { attempts: buzz.attempts } : {}),
      ...(voided ? { voided } : {}),
      ...(Object.keys(adjustments).length ? { adjustments } : {}),
      before: Object.fromEntries(snapshot.players.map((person) => [person.id, standingOf(person)])),
    },
  };
  return { question, correctOptionIndex, correctText, ...(finalPodium ? { finalPodium } : {}), next };
}

function standingOf({ score, lives, correctAnswers, reactionMs, streak, rank, prevRank, teamPoints, teamId }: PlayerBefore): PlayerBefore {
  return { score, lives, correctAnswers, reactionMs, streak, rank, prevRank, teamPoints, teamId };
}

/** The record of a buzzer question: who took the floor how often, and every verdict. */
function buzzerRoundRecord(questionIndex: number, players: Array<{ id: string; lastCorrect?: boolean; roundScore?: number; roundReactionMs?: number }>, attempts: BuzzAttempt[]): RoundRecord {
  return {
    questionIndex,
    attempts,
    results: players.map((person) => {
      const buzzes = attempts.filter((attempt) => attempt.playerId === person.id).length;
      return {
        playerId: person.id,
        answered: buzzes > 0,
        buzzes,
        correct: person.lastCorrect === true,
        ...(person.lastCorrect === true && (person.roundReactionMs ?? 0) > 0 ? { elapsedMs: person.roundReactionMs } : {}),
        points: person.roundScore ?? 0,
        speedBonus: 0,
      };
    }),
  };
}
