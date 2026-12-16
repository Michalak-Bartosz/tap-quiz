import { describe, expect, it } from 'vitest';
import { rankTeams } from './scoring';
import { everyActivePlayerAnswered } from './roomSnapshots';
import { DEFAULT_ROOM_OPTIONS } from './roomOptions';
import type { Player } from '../domain';

const teams = [
  { id: 'a', name: 'Alpha', color: '#111' },
  { id: 'b', name: 'Beta', color: '#222' },
  { id: 'c', name: 'Gamma', color: '#333' },
];

describe('rankTeams by average score', () => {
  it('does not favour the bigger team', () => {
    const players = [
      { teamId: 'a', score: 400 }, { teamId: 'a', score: 400 }, { teamId: 'a', score: 400 },
      { teamId: 'b', score: 700 },
    ];
    const [first, second] = rankTeams(teams, players);
    expect(first).toMatchObject({ team: { id: 'b' }, averageScore: 700, totalScore: 700, rank: 1 });
    expect(second).toMatchObject({ team: { id: 'a' }, averageScore: 400, totalScore: 1200, rank: 2 });
  });
  it('ranks an empty team last with zero average', () => {
    const standings = rankTeams(teams, [{ teamId: 'a', score: 10 }]);
    expect(standings[2]).toMatchObject({ team: { id: 'c' }, averageScore: 0, membersCount: 0 });
  });
  it('shares a rank on equal exact averages and breaks display ties on the exact value', () => {
    const tied = rankTeams(teams.slice(0, 2), [{ teamId: 'a', score: 100 }, { teamId: 'b', score: 50 }, { teamId: 'b', score: 150 }]);
    expect(tied.map((s) => s.rank)).toEqual([1, 1]);
    const close = rankTeams(teams.slice(0, 2), [{ teamId: 'a', score: 100 }, { teamId: 'b', score: 100 }, { teamId: 'b', score: 101 }]);
    expect(close.map((s) => s.team.id)).toEqual(['b', 'a']);
    expect(close.map((s) => s.rank)).toEqual([1, 2]);
  });
});

const player = (id: string, connected: boolean): Player => ({ id, token: `t-${id}`, nickname: id, score: 0, correctAnswers: 0, reactionMs: 0, connected } as Player);
const base = (players: Player[], answered: string[], extra = {}) => ({
  phase: 'QUESTION_ACTIVE' as const,
  players,
  answers: Object.fromEntries(answered.map((id) => [`t-${id}`, { selectedOption: 0, timestamp: 1, answeredDuringAudioClip: false }])),
  options: DEFAULT_ROOM_OPTIONS,
  ...extra,
});

describe('everyActivePlayerAnswered', () => {
  it('waits for every connected Player', () => {
    expect(everyActivePlayerAnswered(base([player('a', true), player('b', true)], ['a']))).toBe(false);
    expect(everyActivePlayerAnswered(base([player('a', true), player('b', true)], ['a', 'b']))).toBe(true);
  });
  it('ignores disconnected Players but never ends with nobody connected', () => {
    expect(everyActivePlayerAnswered(base([player('a', true), player('b', false)], ['a']))).toBe(true);
    expect(everyActivePlayerAnswered(base([player('a', false)], []))).toBe(false);
    expect(everyActivePlayerAnswered(base([], []))).toBe(false);
  });
  it('respects the option, the phase and an audio clip', () => {
    const players = [player('a', true)];
    expect(everyActivePlayerAnswered(base(players, ['a'], { options: { ...DEFAULT_ROOM_OPTIONS, autoEndWhenAllAnswered: false } }))).toBe(false);
    expect(everyActivePlayerAnswered(base(players, ['a'], { phase: 'ROUND_SUMMARY' }))).toBe(false);
    expect(everyActivePlayerAnswered(base(players, ['a'], { audioClipActive: true }))).toBe(false);
  });
  it('counts a late joiner as active until they answer', () => {
    expect(everyActivePlayerAnswered(base([player('a', true), player('late', true)], ['a']))).toBe(false);
  });

  it('ranks an empty team below a populated team, even when both have 0 points', () => {
    const standings = rankTeams(teams, [{ teamId: 'b', score: 0 }]);
    expect(standings[0].team.id).toBe('b');
    expect(standings.slice(1).every((standing) => standing.rank === 2)).toBe(true);
  });
});
