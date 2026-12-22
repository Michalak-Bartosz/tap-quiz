/**
 * End-of-game results export (CSV for spreadsheets, JSON with full detail).
 * Pure functions only; the download itself lives in the app layer.
 */
import { deliveryAt } from '../round/rules';
import { baseLanguageOf, correctAnswerCode, correctAnswerText, decodeSequence, sliderValueAt, playerOptions, questionKindOf, rankPlayers, rankTeams, speedBonusFor, type Player, type Question, type RoomSnapshot, type RoundRecord } from '../domain';
import { quizForPlayer } from './roomSnapshots';
import { translate, type Locale, type TranslationKey } from '../i18n';
import { teamLabel } from '../i18n/teamNames';
import { buildQuizStats } from '../quiz/quizStats';
import { buildPlayerStats } from '../quiz/playerStats';

const RESULTS_FORMAT_VERSION = 1;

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
        selectedOption: answer.selectedOption,
        ...(answer.text !== undefined ? { text: answer.text } : {}),
        correct,
        elapsedMs: Math.max(0, answer.timestamp - (answerWindowStart ?? answer.timestamp)),
        points,
        speedBonus: correct ? speedBonusFor(points, scoringMode, question.pointsWeight) : 0,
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
  if (questionKindOf(question) === 'ORDERING') {
    const shown = playerOptions(question);
    return decodeSequence(code, shown.length).map((index) => shown[index]).join(' > ');
  }
  return question.options[code] ?? String(code);
}

export type ResultsExport = ReturnType<typeof buildResultsExport>;

export function buildResultsExport(snapshot: RoomSnapshot, exportedAt: Date = new Date(), locale: Locale = 'en') {
  const ranked = rankPlayers(snapshot.players);
  const history = snapshot.history ?? [];
  const recordFor = (questionIndex: number) => history.find((record) => record.questionIndex === questionIndex);
  const findTeam = (teamId?: string) => snapshot.teams.find((team) => team.id === teamId);
  // The way it was really answered: the Room's rules over the author's choice, and the buzzer when somebody did buzz in.
  const delivered = (index: number) => (recordFor(index)?.attempts?.length ? 'buzzer' as const : deliveryAt(snapshot, index));
  const teamDisplay = (teamId?: string) => teamLabel(findTeam(teamId), locale);
  return {
    formatVersion: RESULTS_FORMAT_VERSION,
    exportedAt: exportedAt.toISOString(),
    quiz: { id: snapshot.quiz.id, title: snapshot.quiz.title, language: baseLanguageOf(snapshot.quiz) },
    playerLanguage: snapshot.playerLanguage ?? 'OWN',
    scoringMode: snapshot.scoringMode ?? 'DYNAMIC',
    teamMode: snapshot.teamMode,
    questions: snapshot.quiz.questions.map((question, index) => ({
      number: index + 1,
      text: question.text,
      kind: questionKindOf(question),
      options: question.options,
      correctAnswer: correctAnswerText(question) ?? describeAnswer(question, correctAnswerCode(question)),
      timeLimitSec: question.timeLimit,
      pointsWeight: question.pointsWeight ?? 1,
      played: Boolean(recordFor(index)),
      ...(delivered(index) !== 'all' ? { delivery: delivered(index) } : {}),
      // Buzzer questions: every go at the floor in order, with what the judge ruled.
      ...(recordFor(index)?.attempts?.length ? {
        attempts: recordFor(index)!.attempts!.map((attempt, order) => ({
          order: order + 1,
          player: snapshot.players.find((person) => person.id === attempt.playerId)?.nickname ?? attempt.playerId,
          verdict: attempt.verdict,
          ...(attempt.answer ? { answer: describeAnswer(question, attempt.answer.option, attempt.answer.text) } : {}),
        })),
      } : {}),
    })),
    statistics: (() => {
      const stats = buildQuizStats(snapshot);
      return {
        summary: stats.summary,
        hardestQuestions: stats.hardest.map((item) => item.number),
        easiestQuestions: stats.easiest.map((item) => item.number),
        questions: stats.questions.map((item) => ({
          number: item.number,
          participants: item.participants,
          answered: item.answered,
          correct: item.correct,
          correctRate: item.correctRate,
          avgTimeSec: item.avgTimeSec,
          mostChosenWrongAnswer: item.topWrong,
          distribution: item.distribution.map((bar) => ({ answer: bar.kind === 'answer' ? bar.label : bar.kind, count: bar.count, correct: bar.correct })),
        })),
      };
    })(),
    playerStatistics: (() => {
      const summary = buildPlayerStats(snapshot);
      return {
        players: summary.players.map(({ id, teamId, ...rest }) => ({ ...rest, ...(teamId ? { team: teamDisplay(teamId) ?? null } : {}) })),
        teams: summary.teams.map(({ id, ...rest }) => ({ ...rest, name: teamDisplay(id) ?? id })),
      };
    })(),
    teams: snapshot.teamMode
      ? rankTeams(snapshot.teams, snapshot.players).map((standing) => ({
        rank: standing.rank, name: teamLabel(standing.team, locale), score: standing.averageScore, totalScore: standing.totalScore, members: standing.membersCount,
      }))
      : [],
    players: ranked.map((person) => ({
      rank: person.rank,
      nickname: person.nickname,
      language: baseLanguageOf(quizForPlayer(snapshot, person)),
      ...(person.teamId ? { team: teamDisplay(person.teamId) ?? null } : {}),
      score: person.score,
      correctAnswers: person.correctAnswers,
      // Lives left at the end.
      ...(person.lives !== undefined ? { lives: person.lives } : {}),
      answers: snapshot.quiz.questions.flatMap((question, index) => {
        const record = recordFor(index);
        if (!record) return [];
        const result = record.results.find((item) => item.playerId === person.id);
        if (!result) return [];
        return [{
          question: index + 1,
          answered: result.answered,
          answer: describeAnswer(question, result.selectedOption, result.text),
          correct: result.correct,
          timeSec: result.elapsedMs === undefined ? null : Math.round(result.elapsedMs) / 1000,
          points: result.points,
          speedBonus: result.speedBonus,
        }];
      }),
    })),
  };
}

/** A plain number (a slider value such as -5) cannot run as a formula, so it stays a number. */
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/** Neutralises spreadsheet formula injection from user-controlled text (nicknames, answers). */
function cell(value: string | number | boolean | null | undefined, sep: string): string {
  if (value === null || value === undefined) return '';
  // Polish spreadsheets expect a decimal comma, which is also what the ";" separator is there for.
  let text = typeof value === 'string' ? value : String(value);
  const plainNumber = typeof value === 'number' || PLAIN_NUMBER.test(text);
  if (!plainNumber && typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (plainNumber && sep === ';') text = text.replace('.', ',');
  return /["\r\n]/.test(text) || text.includes(sep) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Wide CSV: one row per Player, four columns per played question. The
 * separator follows the locale's spreadsheet convention (Polish Excel expects
 * ";"), and the UTF-8 BOM makes Excel read Polish letters correctly.
 */
export function resultsToCsv(data: ResultsExport, locale: Locale): string {
  const sep = locale === 'pl' ? ';' : ',';
  const t = (key: TranslationKey) => translate(locale, key);
  const played = data.questions.filter((question) => question.played);
  const withLives = data.players.some((person) => 'lives' in person);
  const header = [t('resultsColRank'), t('resultsColPlayer'), t('resultsColLanguage'), ...(data.teamMode ? [t('resultsColTeam')] : []),
    t('resultsColScore'), t('resultsColCorrect'), ...(withLives ? [t('resultsColLives')] : [])];
  for (const question of played) {
    const prefix = `Q${question.number}`;
    header.push(`${prefix} ${t('resultsColAnswer')}`, `${prefix} ${t('resultsColIsCorrect')}`,
      `${prefix} ${t('resultsColPoints')}`, `${prefix} ${t('resultsColTime')}`);
  }
  const rows = data.players.map((person) => {
    const row: Array<string | number | null> = [person.rank ?? '', person.nickname, person.language.toUpperCase(),
      ...(data.teamMode ? [person.team ?? ''] : []), person.score, person.correctAnswers, ...(withLives ? [('lives' in person ? person.lives : '') ?? ''] : [])];
    for (const question of played) {
      const result = person.answers.find((item) => item.question === question.number);
      row.push(result?.answer ?? '', result ? (result.correct ? t('resultsYes') : t('resultsNo')) : '',
        result?.points ?? '', result?.timeSec ?? '');
    }
    return row;
  });
  const statRows: Array<Array<string | number | null>> = [];
  if (data.statistics.questions.length) {
    const text = (number: number) => data.questions.find((question) => question.number === number)?.text ?? '';
    statRows.push([], [t('statsCsvQuestion'), t('statsCsvQuestionText'), t('statsCsvCorrectPct'), t('statsCsvAnswered'), t('statsCsvAvgTime'), t('statsCsvTopWrong'), t('statsCsvTopWrongCount')],
      ...data.statistics.questions.map((item) => [`Q${item.number}`, text(item.number), Math.round(item.correctRate * 100), item.answered, item.avgTimeSec,
        item.mostChosenWrongAnswer?.label ?? '', item.mostChosenWrongAnswer?.count ?? '']));
  }
  const summary = data.playerStatistics;
  if (summary.players.some((person) => person.played > 0)) {
    statRows.push([], [t('statsCsvPlayerSummary')],
      [t('resultsColPlayer'), t('statsCsvAccuracyPct'), t('statsCsvAvgTime'), t('statsCsvFastest'), t('statsCsvStreak')],
      ...summary.players.map((person) => [person.nickname, Math.round(person.accuracy * 100), person.avgCorrectTimeSec, person.fastestSec, person.bestStreak]));
  }
  if (summary.teams.length) {
    statRows.push([], [t('statsCsvTeamSummary')],
      [t('resultsColTeam'), t('statsCsvAvgScore'), t('statsCsvTotalScore'), t('statsCsvAccuracyPct'), t('statsCsvAvgTime')],
      ...summary.teams.map((team) => [team.name, team.averageScore, team.totalScore, Math.round(team.accuracy * 100), team.avgCorrectTimeSec]));
  }
  const body = [header, ...rows, ...statRows].map((row) => row.map((value) => cell(value, sep)).join(sep)).join('\r\n');
  return `﻿${body}\r\n`;
}

export function resultsToJson(data: ResultsExport): string {
  return JSON.stringify(data, null, 2);
}

/** ASCII-only, filesystem-safe file stem: "<quiz>-results-YYYY-MM-DD". */
export function resultsFileStem(title: string, date: Date = new Date()): string {
  const slug = title
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return `${slug || 'tapquiz'}-results-${date.toISOString().slice(0, 10)}`;
}
