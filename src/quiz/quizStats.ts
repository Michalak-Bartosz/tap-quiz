/**
 * Post-game quiz statistics, derived purely from the Host's round history
 * (the same data the results export uses). No I/O, no React.
 */
import {
  correctAnswerCode, correctOptions, normalizeAnswerText, pickedOptions, questionKindOf, sliderStepCount, sliderValueAt,
  type Question, type RoomSnapshot, type RoundRecord,
} from '../domain';
import { describeAnswer } from '../game/gameResults';

/** A number with a true minus sign, so a range such as "−5 – −2" cannot be misread as "-5--2". */
const signed = (value: number, locale?: string) => (locale ? new Intl.NumberFormat(locale, { maximumFractionDigits: 6, useGrouping: false }).format(value) : String(value)).replace('-', '\u2212');

/** One bar of an answer distribution. `kind` tells the chart how to label special bars. */
export type AnswerBucket = { label: string; count: number; correct: boolean; kind?: 'answer' | 'none' | 'other' };

export type QuestionStats = {
  questionIndex: number;
  number: number;
  text: string;
  kind: ReturnType<typeof questionKindOf>;
  /** Players who were in the round (answered or not). */
  participants: number;
  answered: number;
  correct: number;
  /** Share of participants who answered correctly, 0..1. Unanswered counts as not correct. */
  correctRate: number;
  avgTimeSec: number | null;
  topWrong: { label: string; count: number } | null;
  distribution: AnswerBucket[];
};

export type QuizStats = {
  questions: QuestionStats[];
  hardest: QuestionStats[];
  easiest: QuestionStats[];
  summary: {
    playedQuestions: number;
    players: number;
    correctRate: number;
    answerRate: number;
    avgTimeSec: number | null;
  };
};

const MAX_DISTRIBUTION_BARS = 5;
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const round1 = (value: number) => Math.round(value * 10) / 10;

type GivenAnswer = { option: number; text?: string; correct: boolean };

/**
 * The people a question is measured by. On the buzzer only those who took the floor could be right or wrong, so the others do not
 * drag its rate down; when nobody did, it counts as a question nobody knew.
 */
function participantsOf(record: RoundRecord): RoundRecord['results'] {
  const onTheFloor = record.attempts ? record.results.filter((result) => result.answered) : [];
  return onTheFloor.length ? onTheFloor : record.results;
}

/** Every answer given: one per Player, or on the buzzer one per attempt (a spoken answer leaves only its verdict). */
function givenAnswers(record: RoundRecord): GivenAnswer[] {
  if (record.attempts) return record.attempts.flatMap(({ answer, verdict }) => answer ? [{ ...answer, correct: verdict === 'correct' }] : []);
  return record.results.flatMap((result) => result.answered && result.selectedOption !== undefined ? [{ option: result.selectedOption, text: result.text, correct: result.correct }] : []);
}

type Group = { label: string; count: number; correct: boolean };

function groupedAnswers(question: Question, record: RoundRecord, locale?: string): Group[] {
  const kind = questionKindOf(question);
  const groups = new Map<string, Group>();
  for (const given of givenAnswers(record)) {
    const label = describeAnswer(question, given.option, given.text, locale);
    // Orderings that differ only in which of two equal items went where are one answer.
    const key = kind === 'TEXT' ? normalizeAnswerText(given.text ?? '') : kind === 'ORDERING' ? label : String(given.option);
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.correct ||= given.correct;
    } else {
      groups.set(key, { label, count: 1, correct: given.correct });
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

function sliderBuckets(question: Question, record: RoundRecord, locale?: string): AnswerBucket[] {
  const slider = question.slider;
  if (!slider) return [];
  const positions = sliderStepCount(slider) + 1;
  const bins = Math.min(MAX_DISTRIBUTION_BARS, positions);
  const start = (bin: number) => Math.ceil((bin * positions) / bins);
  const correctCode = correctAnswerCode(question);
  return Array.from({ length: bins }, (_, bin) => {
    const first = start(bin);
    const last = start(bin + 1) - 1;
    const count = givenAnswers(record).filter(({ option }) => option >= first && option <= last).length;
    const low = sliderValueAt(slider, first);
    const high = sliderValueAt(slider, last);
    return { label: low === high ? signed(low, locale) : `${signed(low, locale)} – ${signed(high, locale)}`, count, correct: correctCode >= first && correctCode <= last, kind: 'answer' as const };
  });
}

function distributionFor(question: Question, record: RoundRecord, groups: Group[], missing: number, locale?: string): AnswerBucket[] {
  const kind = questionKindOf(question);
  let bars: AnswerBucket[];
  if (kind === 'CHOICE' || kind === 'MULTI') {
    // One bar per option; with several correct answers one Player counts in every bar they ticked.
    const picks = givenAnswers(record).map(({ option }) => pickedOptions(kind, option));
    const correct = correctOptions(question);
    bars = question.options.map((label, index) => ({ label, count: picks.filter((picked) => picked.includes(index)).length, correct: correct.includes(index), kind: 'answer' as const }));
  } else if (kind === 'SLIDER') {
    bars = sliderBuckets(question, record, locale);
  } else {
    const top = groups.slice(0, MAX_DISTRIBUTION_BARS).map((group) => ({ ...group, kind: 'answer' as const }));
    const rest = groups.slice(MAX_DISTRIBUTION_BARS).reduce((sum, group) => sum + group.count, 0);
    bars = rest > 0 ? [...top, { label: '', count: rest, correct: false, kind: 'other' as const }] : top;
  }
  return missing > 0 ? [...bars, { label: '', count: missing, correct: false, kind: 'none' }] : bars;
}

function buildQuestionStats(question: Question, record: RoundRecord, locale?: string): QuestionStats {
  const results = participantsOf(record);
  const participants = results.length;
  const answeredResults = results.filter((result) => result.answered);
  const correct = results.filter((result) => result.correct).length;
  const times = answeredResults.flatMap((result) => (result.elapsedMs === undefined ? [] : [result.elapsedMs]));
  const groups = groupedAnswers(question, record, locale);
  const topWrong = groups.find((group) => !group.correct);
  return {
    questionIndex: record.questionIndex,
    number: record.questionIndex + 1,
    text: question.text,
    kind: questionKindOf(question),
    participants,
    answered: answeredResults.length,
    correct,
    correctRate: participants ? round3(correct / participants) : 0,
    avgTimeSec: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length / 100) / 10 : null,
    topWrong: topWrong ? { label: topWrong.label, count: topWrong.count } : null,
    distribution: distributionFor(question, record, groups, participants - answeredResults.length, locale),
  };
}

export function buildQuizStats(snapshot: Pick<RoomSnapshot, 'quiz' | 'history'>, locale?: string): QuizStats {
  const questions = (snapshot.history ?? [])
    .flatMap((record) => {
      const question = snapshot.quiz.questions[record.questionIndex];
      return question && record.results.length ? [buildQuestionStats(question, record, locale)] : [];
    })
    .sort((a, b) => a.questionIndex - b.questionIndex);

  const participantTotal = questions.reduce((sum, q) => sum + q.participants, 0);
  const answeredTotal = questions.reduce((sum, q) => sum + q.answered, 0);
  const correctTotal = questions.reduce((sum, q) => sum + q.correct, 0);
  const timed = questions.filter((q) => q.avgTimeSec !== null);
  const timedWeight = timed.reduce((sum, q) => sum + q.answered, 0);
  const avgTimeSec = timedWeight
    ? round1(timed.reduce((sum, q) => sum + (q.avgTimeSec as number) * q.answered, 0) / timedWeight)
    : null;

  // Hardest/easiest lists never overlap: each takes at most half of the questions.
  // When every question went equally well (say, nobody scored) there is no hardest or easiest question to point at.
  const allEqual = questions.every((q) => q.correctRate === questions[0].correctRate);
  const listSize = allEqual ? 0 : Math.min(3, Math.floor(questions.length / 2));
  const byRate = [...questions].sort((a, b) => a.correctRate - b.correctRate || a.questionIndex - b.questionIndex);
  const hardest = byRate.slice(0, listSize);
  const easiest = [...byRate].reverse().slice(0, listSize)
    .sort((a, b) => b.correctRate - a.correctRate || a.questionIndex - b.questionIndex);

  return {
    questions,
    hardest,
    easiest,
    summary: {
      playedQuestions: questions.length,
      // Everybody who played at least one question: with one Player asked at a time no single question has them all.
      players: new Set((snapshot.history ?? []).flatMap((record) => record.results.map((result) => result.playerId))).size,
      correctRate: participantTotal ? round3(correctTotal / participantTotal) : 0,
      answerRate: participantTotal ? round3(answeredTotal / participantTotal) : 0,
      avgTimeSec,
    },
  };
}
