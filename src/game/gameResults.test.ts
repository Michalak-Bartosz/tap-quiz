import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { roomSnapshotFromHostState, toPersistedHostState } from './roomSnapshots';
import { buildRoundRecord, describeAnswer } from './gameResults';
import { buildResultsExport, resultsFileStem, resultsToCsv, resultsToJson } from './resultsReport';

const q0 = DEFAULT_DEMO_QUIZ.questions[0];
function player(id: string, nickname: string, extra: Partial<Player> = {}): Player {
  return { id, token: `t-${id}`, nickname, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra };
}
function snapshot(): RoomSnapshot {
  const players = [
    player('a', '=HYPERLINK("x")', { score: 900, rank: 1, correctAnswers: 1, roundScore: 900, lastCorrect: true }),
    player('b', 'Zażółć; "gęślą"', { score: 0, rank: 2, roundScore: 0, lastCorrect: false }),
    player('c', 'Cichy', { score: 0, rank: 2, roundScore: 0, lastCorrect: false }),
  ];
  const record = buildRoundRecord({
    questionIndex: 0, question: q0, players, scoringMode: 'DYNAMIC', answerWindowStart: 1000,
    answers: {
      't-a': { selectedOption: q0.correctOptionIndex, timestamp: 3500, answeredDuringAudioClip: false },
      't-b': { selectedOption: (q0.correctOptionIndex + 1) % q0.options.length, timestamp: 2000, answeredDuringAudioClip: false },
    },
  });
  return { phase: 'FINAL_PODIUM', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players, teams: [], teamMode: false,
    roundAnswers: 2, history: [record] };
}

describe('game results export', () => {
  it('records answered, wrong and missing answers per Player', () => {
    const [record] = snapshot().history!;
    expect(record.results.map((r) => [r.answered, r.correct])).toEqual([[true, true], [true, false], [false, false]]);
    expect(record.results[0].elapsedMs).toBe(2500);
    expect(record.results[2].selectedOption).toBeUndefined();
  });

  it('builds JSON with per-question detail and ranks', () => {
    const data = JSON.parse(resultsToJson(buildResultsExport(snapshot(), new Date('2026-01-02T03:04:05Z'))));
    expect(data.exportedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(data.players).toHaveLength(3);
    expect(data.players[0].answers[0]).toMatchObject({ question: 1, correct: true, timeSec: 2.5 });
    expect(data.players.find((p: { nickname: string }) => p.nickname === 'Cichy').answers[0]).toMatchObject({ answered: false, answer: '', timeSec: null });
    expect(data.questions[0].played).toBe(true);
    expect(data.questions[1].played).toBe(false);
  });

  it('lists the teams that played, as the podium does: not one nobody joined', () => {
    const base = snapshot();
    const teams = [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }];
    const data = buildResultsExport({ ...base, teamMode: true, teams, players: base.players.map((person) => ({ ...person, teamId: 'red' })) });
    expect(data.teams.map((team) => team.name)).toEqual(['Red']);
  });

  it('writes an Excel-friendly CSV: BOM, CRLF, locale separator, quoting and formula guard', () => {
    const data = buildResultsExport(snapshot());
    const pl = resultsToCsv(data, 'pl');
    expect(pl.startsWith('﻿Miejsce;Gracz;Punkty')).toBe(true);
    expect(pl).toContain('\r\n');
    expect(pl).toContain("'=HYPERLINK(\"\"x\"\")".replace(/^/, '"').replace(/$/, '"'));
    expect(pl).toContain('"Zażółć; ""gęślą"""');
    expect(resultsToCsv(data, 'en').split('\r\n')[0]).toBe('﻿Rank,Player,Score,Correct answers,Q1 answer,Q1 correct,Q1 points,Q1 time (s)');
    expect(pl.split('\r\n')).toHaveLength(14); // header + 3 players + question stats block + player summary block + trailing newline
    expect(pl).toContain('Podsumowanie graczy');
  });

  it('names the language only when Players played in different ones', () => {
    const data = buildResultsExport(snapshot());
    data.players[0].language = 'pl';
    expect(resultsToCsv(data, 'en').split('\r\n')[0]).toContain('Player,Language,Score');
  });

  it('describes ordering answers in the order the Player built', () => {
    const ordering = { ...q0, kind: 'ORDERING' as const, options: ['A', 'B', 'C'], correctOptionIndex: 0 };
    expect(describeAnswer(ordering, undefined)).toBe('');
    expect(describeAnswer(ordering, 0).split(' → ')).toHaveLength(3);
  });

  it('makes safe ASCII file names', () => {
    const date = new Date('2026-05-06T10:00:00Z');
    expect(resultsFileStem('Zażółć gęślą jaźń / ../?', date)).toBe('zazolc-gesla-jazn-results-2026-05-06');
    expect(resultsFileStem('???', date)).toBe('tapquiz-results-2026-05-06');
    // The podium picture's name keeps a title that speaks of results as it is.
    expect(resultsFileStem('Exam results 7b', date, 'podium')).toBe('exam-results-7b-podium-2026-05-06');
    expect(resultsFileStem('a'.repeat(200), date).length).toBeLessThan(90);
  });

  it('keeps the round history across a Host reload', () => {
    const source = snapshot();
    const session = { roomId: 'room', roomKey: 'key', ...toPersistedHostState(source, 1) };
    expect(roomSnapshotFromHostState(JSON.parse(JSON.stringify(session)))?.history).toEqual(source.history);
  });

  it('keeps negative slider values numeric and uses the decimal comma in Polish', () => {
    const data = buildResultsExport(snapshot());
    const slider = { ...data, players: data.players.map((p, i) => ({ ...p, answers: p.answers.map((a) => ({ ...a, answer: i === 0 ? '-5' : '-Rome', timeSec: 1.5 })) })) };
    const en = resultsToCsv(slider, 'en');
    expect(en).toContain(',-5,');
    expect(en).toContain(",'-Rome,");
    const pl = resultsToCsv(slider, 'pl');
    expect(pl).toContain(';-5;');
    expect(pl).toContain(';1,5');
    expect(pl).not.toContain('1.5');
  });
});

describe('results of buzzer and "1 z 10" games', () => {
  it('lists the attempts of a buzzer question and the lives left, and adds a Lives column only when somebody has lives', () => {
    const base = snapshot();
    const players = base.players.map((person, index) => ({ ...person, lives: index === 0 ? 2 : 0 }));
    const record = { ...base.history![0], attempts: [{ attempt: 0, playerId: 'b', claimedAt: 1, verdict: 'wrong' as const }, { attempt: 1, playerId: 'a', claimedAt: 2, verdict: 'correct' as const }] };
    const data = buildResultsExport({ ...base, players, history: [record] }, new Date(0), 'en');
    expect(data.questions[0].attempts).toEqual([{ order: 1, player: 'Zażółć; "gęślą"', verdict: 'wrong' }, { order: 2, player: '=HYPERLINK("x")', verdict: 'correct' }]);
    expect(data.players.map((person) => person.lives)).toEqual([2, 0, 0]);
    expect(resultsToCsv(data, 'en').split('\r\n')[0]).toContain('Lives left');
    expect(resultsToCsv(buildResultsExport(base, new Date(0), 'en'), 'en').split('\r\n')[0]).not.toContain('Lives left');
  });

  it('puts what each Player answered on the buzzer in their answer column, and nothing for a go judged aloud', () => {
    const base = snapshot();
    const record = { ...base.history![0], attempts: [
      { attempt: 0, playerId: 'b', claimedAt: 1, verdict: 'wrong' as const, answer: { option: 1 } },
      { attempt: 1, playerId: 'a', claimedAt: 2, verdict: 'correct' as const },
    ] };
    const data = buildResultsExport({ ...base, history: [record] }, new Date(0), 'en');
    const answerOf = (nickname: string) => data.players.find((person) => person.nickname === nickname)?.answers[0]?.answer;
    expect(answerOf(base.players[1].nickname)).toBe(base.quiz.questions[0].options[1]);
    expect(answerOf(base.players[0].nickname)).toBe('');
  });
});
