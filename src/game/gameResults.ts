/**
 * Per-question round records and answer descriptions, used while the game runs.
 * The end-of-game report lives in resultsReport.ts, which loads on demand.
 */
import { decodeChoices, decodeSequence, sliderValueAt, playerOptions, questionKindOf, speedBonusFor, type Player, type Question, type RoomSnapshot, type RoundRecord } from '../domain';

/** Builds the record of one finished question from the scored Players. */
export function buildRoundRecord(input: {
  questionIndex: number;
  question: Pick<Question, 'pointsWeight'>;
  players: Player[];
  answers: NonNullable<RoomSnapshot['answers']>;
  answerWindowStart: number | undefined;
  scoringMode: NonNullable<RoomSnapshot['scoringMode']>;
}): RoundRecord {
  const { questionIndex, question, players, answers, answerWindowStart, scoringMode } = input;
  return {
    questionIndex,
    results: players.map((person) => {
      const answer = answers[person.token];
      const correct = person.lastCorrect === true;
      const points = person.roundScore ?? 0;
      if (!answer) return { playerId: person.id, answered: false, correct: false, points, speedBonus: 0 };
      return {
        playerId: person.id,
        answered: true,
        ...(answer.selectedOption !== undefined ? { selectedOption: answer.selectedOption } : {}),
        ...(answer.text !== undefined ? { text: answer.text } : {}),
        correct,
        elapsedMs: Math.max(0, answer.timestamp - (answerWindowStart ?? answer.timestamp)),
        points,
        speedBonus: correct && answer.aloud === undefined ? speedBonusFor(points, scoringMode, question.pointsWeight) : 0,
        ...(answer.answeredDuringAudioClip ? { answeredDuringAudioClip: true } : {}),
      };
    }),
  };
}

/** Human-readable text of an answer code, in the Player's own coordinates. */
export function describeAnswer(question: Question, code: number | undefined, text?: string, locale?: string): string {
  if (code === undefined) return '';
  const kind = questionKindOf(question);
  if (kind === 'TEXT') return text ?? '';
  // A spoken answer is judged by the Host and leaves no code behind.
  if (kind === 'ORAL') return '';
  if (kind === 'SLIDER' && question.slider) {
    const value = sliderValueAt(question.slider, code);
    return locale ? new Intl.NumberFormat(locale, { maximumFractionDigits: 6, useGrouping: false }).format(value) : String(value);
  }
  if (kind === 'MULTI') return decodeChoices(code).map((index) => question.options[index]).join(' + ');
  if (kind === 'ORDERING') {
    const shown = playerOptions(question);
    return decodeSequence(code, shown.length).map((index) => shown[index]).join(' → ');
  }
  return question.options[code] ?? String(code);
}
