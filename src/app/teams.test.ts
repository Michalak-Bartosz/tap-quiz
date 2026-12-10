import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Player } from '../domain';
import { TEAM_PALETTE } from './constants';
import { balancedTeamAssignments, makeTeams } from './teams';

afterEach(() => vi.restoreAllMocks());

const person = (id: string, nickname: string): Player =>
  ({ id, token: `t-${id}`, nickname, score: 0, connected: true, correctAnswers: 0, reactionMs: 0 });

describe('makeTeams', () => {
  it('numbers teams and takes names and colours from the palette', () => {
    const teams = makeTeams(3);
    expect(teams.map((team) => team.id)).toEqual(['team-1', 'team-2', 'team-3']);
    expect(teams.map((team) => team.name)).toEqual(TEAM_PALETTE.slice(0, 3).map((entry) => entry.name));
    expect(teams[1].color).toBe(TEAM_PALETTE[1].color);
  });
  it('returns nothing for zero teams', () => {
    expect(makeTeams(0)).toEqual([]);
  });
});

describe('balancedTeamAssignments', () => {
  const teams = makeTeams(2);
  it('deals players alphabetically round-robin', () => {
    const players = [person('c', 'Cleo'), person('a', 'Ada'), person('b', 'Bea'), person('d', 'Dan')];
    const result = balancedTeamAssignments(players, teams);
    expect(result.get('a')).toBe('team-1');
    expect(result.get('b')).toBe('team-2');
    expect(result.get('c')).toBe('team-1');
    expect(result.get('d')).toBe('team-2');
  });
  it('does not reorder the input list', () => {
    const players = [person('b', 'Bea'), person('a', 'Ada')];
    balancedTeamAssignments(players, teams);
    expect(players.map((entry) => entry.id)).toEqual(['b', 'a']);
  });
  it('keeps team sizes within one of each other when shuffling', () => {
    const players = Array.from({ length: 7 }, (_, index) => person(`p${index}`, `Nick${index}`));
    const result = balancedTeamAssignments(players, makeTeams(3), true);
    expect(result.size).toBe(7);
    const sizes = makeTeams(3).map((team) => [...result.values()].filter((id) => id === team.id).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
  it('uses the random source when shuffling, so a different draw gives a different order', () => {
    const players = Array.from({ length: 6 }, (_, index) => person(`p${index}`, `Nick${index}`));
    const draw = (value: number) => {
      vi.spyOn(crypto, 'getRandomValues').mockImplementation(((array: Uint32Array) => { array[0] = value; return array; }) as never);
      const order = [...balancedTeamAssignments(players, makeTeams(6), true).entries()].map(([id, team]) => `${id}:${team}`);
      vi.restoreAllMocks();
      return order.join();
    };
    expect(draw(0)).not.toBe(draw(3));
  });
  it('handles an empty player list', () => {
    expect(balancedTeamAssignments([], teams).size).toBe(0);
  });
});
