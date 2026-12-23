import { describe, expect, it } from 'vitest';
import { rankTeams, withTeamPoints } from './scoring';
import { everyActivePlayerAnswered } from './roomSnapshots';
import { DEFAULT_ROOM_OPTIONS } from './roomOptions';
import type { Player } from '../domain';

const teams = [
  { id: 'a', name: 'Alpha', color: '#111' },
  { id: 'b', name: 'Beta', color: '#222' },
  { id: 'c', name: 'Gamma', color: '#333' },
];

/** Players as the game leaves them: each with what they brought to their team. */
const brought = (...list: Array<[team: string, points: number]>) => list.map(([teamId, points]) => ({ teamId, score: points, teamPoints: points }));

describe('withTeamPoints', () => {
  const played = (teamId: string, roundScore: number) => ({ teamId, roundScore, lastCorrect: roundScore > 0 as boolean | undefined, teamPoints: 0 });
  const satOut = (teamId: string) => ({ teamId, roundScore: 0, lastCorrect: undefined, teamPoints: 0 });
  it('gives a team the average of everybody who played the question, so size does not matter', () => {
    const players = withTeamPoints([played('a', 900), played('a', 0), played('a', 0), played('b', 300)]);
    expect(players.map((person) => person.teamPoints)).toEqual([300, 0, 0, 300]);
  });
  it('counts only those who played: one asked alone brings their whole result', () => {
    const players = withTeamPoints([played('a', 900), satOut('a'), satOut('b')]);
    expect(players.map((person) => person.teamPoints)).toEqual([900, 0, 0]);
  });
  it('adds up over questions and leaves Players without a team alone', () => {
    const [ann, solo] = withTeamPoints([{ teamId: 'a', roundScore: 100, lastCorrect: true, teamPoints: 50 }, { roundScore: 100, lastCorrect: true }] as Array<{ teamId?: string; roundScore: number; lastCorrect: boolean; teamPoints?: number }>);
    expect(ann.teamPoints).toBe(150);
    expect(solo.teamPoints).toBeUndefined();
  });
});

describe('rankTeams by team score', () => {
  it('ranks by what the members brought, not by their own totals', () => {
    const [first, second] = rankTeams(teams, [
      { teamId: 'a', score: 900, teamPoints: 300 }, { teamId: 'a', score: 900, teamPoints: 300 },
      { teamId: 'b', score: 700, teamPoints: 700 },
    ]);
    expect(first).toMatchObject({ team: { id: 'b' }, score: 700, totalScore: 700, rank: 1 });
    expect(second).toMatchObject({ team: { id: 'a' }, score: 600, totalScore: 1800, rank: 2 });
  });
  it('ranks an empty team last with a zero score and never shows less than zero', () => {
    const standings = rankTeams(teams, brought(['a', -250]));
    expect(standings[0]).toMatchObject({ team: { id: 'a' }, score: 0 });
    expect(standings[2]).toMatchObject({ score: 0, membersCount: 0 });
  });
  it('keeps teams equal when their shares are thirds, and gives teams showing the same score one place', () => {
    const tied = rankTeams(teams.slice(0, 2), brought(['a', 1000 / 3], ['a', 1000 / 3], ['a', 1000 / 3], ['b', 1000]));
    expect(tied.map((standing) => standing.rank)).toEqual([1, 1]);
    // 100 and 100.2 both read "100": one place, listed by name, and the next place is skipped.
    const close = rankTeams(teams, brought(['a', 100], ['b', 100.2], ['c', 99]));
    expect(close.map((standing) => [standing.score, standing.rank])).toEqual([[100, 1], [100, 1], [99, 3]]);
    expect(close.map((standing) => standing.team.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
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
