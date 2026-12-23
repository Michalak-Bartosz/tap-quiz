import { describe, expect, it } from 'vitest';
import type { Player, RoundRecord, Team } from '../domain';
import { podiumEntries } from '../game/podiumImage';
import { buildPlayerStats } from './playerStats';

const person = (id: string, score: number, teamId?: string): Player => ({ id, token: id, nickname: id.toUpperCase(), score, connected: true, correctAnswers: 0, reactionMs: 0, ...(teamId ? { teamId } : {}) });
const result = (playerId: string, correct: boolean, elapsedMs = 2000) => ({ playerId, answered: true, selectedOption: 0, correct, elapsedMs, points: 0, speedBonus: 0 });
const history: RoundRecord[] = [
  { questionIndex: 0, results: [result('a', true, 1000), result('b', true, 3000)] },
  { questionIndex: 1, results: [result('a', true, 1000), result('b', false)] },
  { questionIndex: 2, results: [result('a', true, 1000), result('b', true, 3000)] },
];
const players: Player[] = [{ ...person('a', 300, 't1'), teamPoints: 300 }, { ...person('b', 200, 't2'), teamPoints: 200 }];
const teams: Team[] = [{ id: 't1', name: 'Red', color: 'red' }, { id: 't2', name: 'Blue', color: 'blue' }, { id: 't3', name: 'Empty', color: 'green' }];

describe('player statistics', () => {
  it('computes accuracy, speed and streak per Player and singles out leaders', () => {
    const stats = buildPlayerStats({ players, teams, teamMode: false, history });
    expect(stats.players[0]).toMatchObject({ id: 'a', played: 3, correct: 3, accuracy: 1, avgCorrectTimeSec: 1, fastestSec: 1, bestStreak: 3 });
    expect(stats.players[1]).toMatchObject({ id: 'b', correct: 2, bestStreak: 1, avgCorrectTimeSec: 3 });
    expect(stats.highlights.fastest?.id).toBe('a');
    expect(stats.highlights.mostAccurate?.id).toBe('a');
    expect(stats.highlights.longestStreak?.id).toBe('a');
    expect(stats.teams).toEqual([]);
  });

  it('names nobody when players tie, and skips teams without members', () => {
    const tied = buildPlayerStats({ players, teams, teamMode: true, history: [{ questionIndex: 0, results: [result('a', true), result('b', true)] }] });
    expect(tied.highlights).toEqual({ fastest: null, mostAccurate: null, longestStreak: null });
    expect(tied.teams.map((team) => team.id)).toEqual(['t1', 't2']);
  });

  it('picks the podium entries, ties included, and team members as detail', () => {
    const solo = podiumEntries({ players: [person('a', 5), person('b', 5), person('c', 3), person('d', 1), person('e', 0)], teams: [], teamMode: false }, 'en');
    expect(solo.map((entry) => [entry.rank, entry.name])).toEqual([[1, 'A'], [1, 'B'], [3, 'C']]);
    const tie = podiumEntries({ players: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => person(id, 5)), teams: [], teamMode: false }, 'en');
    expect(tie).toHaveLength(7);
    const none = podiumEntries({ players: ['a', 'b', 'c'].map((id) => person(id, 0)), teams: [], teamMode: false }, 'en');
    expect(none).toEqual([]);
    const grouped = podiumEntries({ players, teams, teamMode: true }, 'en');
    expect(grouped.map((entry) => entry.detail)).toEqual(['A', 'B']);
  });

  it('leaves buzzer questions a Player never answered out of their accuracy and streak', () => {
    const buzz: RoundRecord = { questionIndex: 3, attempts: [], results: [result('b', true), { ...result('a', false), answered: false }] };
    const stats = buildPlayerStats({ players, teams, teamMode: false, history: [...history, buzz] });
    expect(stats.players.find((entry) => entry.id === 'a')).toMatchObject({ played: 3, accuracy: 1, bestStreak: 3 });
    expect(stats.players.find((entry) => entry.id === 'b')).toMatchObject({ played: 4, correct: 3 });
  });
});
