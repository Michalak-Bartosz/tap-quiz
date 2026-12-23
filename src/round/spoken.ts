/**
 * Answers given aloud. A Player who is only a physical button has no phone to tap or type on, so whatever the app would
 * judge from a phone is said out loud and settled by the Host (or the judge).
 */
import type { Player, RoomSnapshot } from '../domain';
import { correctAnswerCode, isAnswerCorrect, questionKindOf } from '../quiz/questionTypes';
import { withAllAcceptedAnswers } from '../quiz/translations';
import { countRoundAnswers } from '../game/roomSnapshots';

/** The Player who has the floor and says the answer, on a question a phone would otherwise answer. */
export function spokenHolder(snapshot: Pick<RoomSnapshot, 'buzz' | 'players'>): Player | undefined {
  if (snapshot.buzz?.step !== 'HELD') return undefined;
  return snapshot.players.find((person) => person.id === snapshot.buzz?.holder && person.noPhone);
}

/** The Player asked alone (single delivery) who says the answer, while their question is open. */
export function spokenTarget(snapshot: Pick<RoomSnapshot, 'phase'> & Partial<Pick<RoomSnapshot, 'target' | 'players'>>): Player | undefined {
  if (snapshot.phase !== 'QUESTION_ACTIVE') return undefined;
  return snapshot.players?.find((person) => person.id === snapshot.target && person.noPhone);
}

/** Kinds where the Host can tap the tile the Player named, so the app judges and the Host need not know the answer. */
export function namesTile(snapshot: Pick<RoomSnapshot, 'quiz' | 'questionIndex'>): boolean {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const kind = question && questionKindOf(question);
  return kind === 'CHOICE' || kind === 'TRUE_FALSE';
}

/** What the Host heard: the tile the Player named, or a verdict on anything else. */
export type SpokenAnswer = { option: number } | { correct: boolean };

export function isSpokenCorrect(snapshot: Pick<RoomSnapshot, 'quiz' | 'questionIndex'>, answer: SpokenAnswer): boolean {
  if ('correct' in answer) return answer.correct;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  return isAnswerCorrect(withAllAcceptedAnswers(snapshot.quiz, question), answer.option);
}

/** Records what the asked Player said aloud (single delivery); null when nobody is being asked aloud. */
export function withSpokenAnswer(snapshot: RoomSnapshot, answer: SpokenAnswer, now: number): RoomSnapshot | null {
  const person = spokenTarget(snapshot);
  if (!person) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const correct = isSpokenCorrect(snapshot, answer);
  // A verdict alone names no answer: the right one stands in for a right answer (a typed text has no code), none for a wrong one.
  const option = 'option' in answer ? answer.option : correct && questionKindOf(question) !== 'TEXT' ? correctAnswerCode(question) : undefined;
  const answers = {
    ...snapshot.answers,
    [person.token]: { ...(option !== undefined ? { selectedOption: option } : {}), timestamp: now, answeredDuringAudioClip: false, aloud: correct },
  };
  const players = snapshot.players.map((candidate) => candidate.id === person.id ? { ...candidate, lastAnswer: option } : candidate);
  return { ...snapshot, answers, players, roundAnswers: countRoundAnswers(players, answers) };
}
