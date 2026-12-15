/**
 * Scoring of one finished question, as a pure function: the Room as it stood when the question closed goes in, the
 * Room in its round-summary state comes out. No React, no network and no clock besides the `now` it is given, so the
 * rules (points, ranking, tie-breaks, final podium, history record) can be tested without a Host.
 */
import { buildRoundRecord } from '../gameResults';
import {
  correctAnswerCode,
  correctAnswerText,
  isAnswerCorrect,
  rankPlayers,
  rankTeams,
  scoreAnswer,
  selectMvp,
  withAllAcceptedAnswers,
  type FinalPodium,
  type Question,
  type RoomSnapshot,
} from '../domain';
import { scoringLimitSeconds } from '../clipAnswerWindow';
import { countRoundAnswers } from '../roomSnapshots';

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

/** Scores the open question of `snapshot` (phase QUESTION_ACTIVE) at time `now`. */
export function scoreRound(snapshot: RoomSnapshot, now: number): ScoredRound {
  const questionIndex = snapshot.questionIndex;
  const question = snapshot.quiz.questions[questionIndex];
  const correctOptionIndex = correctAnswerCode(question);
  const correctText = correctAnswerText(question);
  const isFinalQuestion = questionIndex === snapshot.quiz.questions.length - 1;
  const answers = snapshot.answers ?? {};
  const scoringLimit = scoringLimitSeconds({
    question,
    answerWindowStartTime: snapshot.answerWindowStartTime,
    endsAt: snapshot.endsAt,
    now,
  });
  const windowStart = snapshot.answerWindowStartTime ?? snapshot.startTime;
  const scoredPlayers = snapshot.players.map((person) => {
    const answer = answers[person.token];
    const isCorrect = Boolean(answer && isAnswerCorrect(withAllAcceptedAnswers(snapshot.quiz, question), answer.selectedOption, answer.text));
    const reactionMs = answer && isCorrect && !answer.answeredDuringAudioClip
      ? Math.max(0, answer.timestamp - (windowStart ?? answer.timestamp))
      : 0;
    const elapsedMs = answer
      ? Math.max(0, answer.timestamp - (windowStart ?? answer.timestamp))
      : 0;
    const pointsGained = answer
      ? scoreAnswer(
        isCorrect,
        elapsedMs,
        scoringLimit,
        snapshot.scoringMode ?? 'DYNAMIC',
        question.pointsWeight,
        answer.answeredDuringAudioClip,
      )
      : 0;
    return {
      ...person,
      score: person.score + pointsGained,
      correctAnswers: person.correctAnswers + Number(isCorrect),
      reactionMs: person.reactionMs + reactionMs,
      roundScore: pointsGained,
      roundReactionMs: reactionMs,
      lastCorrect: isCorrect,
    };
  });
  const rankedPlayers = rankPlayers(scoredPlayers);
  const finalPodium: FinalPodium | undefined = isFinalQuestion ? {
    finalStandings: rankedPlayers.map((person) => ({
      playerId: person.id,
      nickname: person.nickname,
      score: person.score,
      rank: person.rank,
      correctAnswersCount: person.correctAnswers,
      totalQuestions: snapshot.quiz.questions.length,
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
    correctOptionIndex,
    podiumReadyEmitted: isFinalQuestion,
    roundAnswers: countRoundAnswers(snapshot.players, answers),
    ...(finalPodium ? { finalPodium } : {}),
    history: [
      ...(snapshot.history ?? []).filter((record) => record.questionIndex !== questionIndex),
      buildRoundRecord({
        questionIndex, question, players: rankedPlayers, answers,
        answerWindowStart: windowStart,
        scoringMode: snapshot.scoringMode ?? 'DYNAMIC',
      }),
    ],
    players: rankedPlayers,
  };
  return { question, correctOptionIndex, correctText, ...(finalPodium ? { finalPodium } : {}), next };
}
