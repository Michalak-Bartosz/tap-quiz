import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Player, RoomSnapshot } from '../domain';
import { TEAM_PALETTE } from './constants';
import { assignTeams, balancedTeamAssignments, canEditTeams, makeTeams, withTeamAssignments } from './teams';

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
  it('leaves an eliminated team and its members as they are, in a game with lives', () => {
    const teams = makeTeams(3);
    const member = (id: string, team: number, lives: number) => ({ id, token: id, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, teamId: teams[team].id, lives });
    const players = [member('a', 0, 0), member('b', 1, 1), member('c', 1, 1), member('d', 1, 1), member('e', 2, 2)];
    const result = balancedTeamAssignments({ players, teams }, true);
    expect(result.has('a')).toBe(false);
    expect([...result.values()].filter((team) => team === teams[0].id)).toHaveLength(0);
    expect([...result.values()].filter((team) => team === teams[1].id)).toHaveLength(2);
  });
  const teams = makeTeams(2);
  it('deals players alphabetically round-robin', () => {
    const players = [person('c', 'Cleo'), person('a', 'Ada'), person('b', 'Bea'), person('d', 'Dan')];
    const result = balancedTeamAssignments({ players, teams });
    expect(result.get('a')).toBe('team-1');
    expect(result.get('b')).toBe('team-2');
    expect(result.get('c')).toBe('team-1');
    expect(result.get('d')).toBe('team-2');
  });
  it('does not reorder the input list', () => {
    const players = [person('b', 'Bea'), person('a', 'Ada')];
    balancedTeamAssignments({ players, teams });
    expect(players.map((entry) => entry.id)).toEqual(['b', 'a']);
  });
  it('keeps team sizes within one of each other when shuffling', () => {
    const players = Array.from({ length: 7 }, (_, index) => person(`p${index}`, `Nick${index}`));
    const result = balancedTeamAssignments({ players, teams: makeTeams(3) }, true);
    expect(result.size).toBe(7);
    const sizes = makeTeams(3).map((team) => [...result.values()].filter((id) => id === team.id).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
  it('uses the random source when shuffling, so a different draw gives a different order', () => {
    const players = Array.from({ length: 6 }, (_, index) => person(`p${index}`, `Nick${index}`));
    const draw = (value: number) => {
      vi.spyOn(crypto, 'getRandomValues').mockImplementation(((array: Uint32Array) => { array[0] = value; return array; }) as never);
      const order = [...balancedTeamAssignments({ players, teams: makeTeams(6) }, true).entries()].map(([id, team]) => `${id}:${team}`);
      vi.restoreAllMocks();
      return order.join();
    };
    expect(draw(0)).not.toBe(draw(3));
  });
  it('handles an empty player list', () => {
    expect(balancedTeamAssignments({ players: [], teams }).size).toBe(0);
  });
});

describe('assignTeams in a game with lives', () => {
  const teams = makeTeams(2);
  const member = (id: string, teamId: string, lives: number) => ({ id, token: id, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, teamId, lives });
  const players = [member('a', 'team-1', 2), member('b', 'team-1', 2), member('c', 'team-2', 0)];
  const room = { teamMode: true, teams, players } as unknown as Parameters<typeof assignTeams>[0];

  it('gives whoever moves the lives of the new team, so a move cannot bring an eliminated team back', () => {
    const moved = assignTeams(room, new Map([['b', 'team-2']]))!;
    expect(moved.map((person) => [person.id, person.teamId, person.lives])).toEqual([['a', 'team-1', 2], ['b', 'team-2', 0], ['c', 'team-2', 0]]);
    expect(assignTeams(room, new Map([['c', 'team-1']]))!.find((person) => person.id === 'c')?.lives).toBe(2);
  });

  it('keeps the lives of both teams when everybody changes places', () => {
    const swapped = assignTeams(room, new Map([['a', 'team-2'], ['b', 'team-2'], ['c', 'team-1']]))!;
    expect(swapped.map((person) => person.lives)).toEqual([0, 0, 2]);
  });

  it('gives those who move together into an empty team the same lives', () => {
    const three = { teamMode: true, teams: makeTeams(3), players: [member('a', 'team-1', 3), member('b', 'team-2', 2), member('c', 'team-2', 2)] } as unknown as Parameters<typeof assignTeams>[0];
    const moved = assignTeams(three, new Map([['a', 'team-3'], ['b', 'team-3']]))!;
    expect(moved.map((person) => [person.teamId, person.lives])).toEqual([['team-3', 3], ['team-3', 3], ['team-2', 2]]);
  });
});

describe('withTeamAssignments', () => {
  const teams = makeTeams(2);
  const players = [person('a', 'Ann'), person('b', 'Bob'), person('c', 'Cy')].map((entry, index) => ({ ...entry, teamId: index ? 'team-2' : 'team-1' }));
  const room = { teamMode: true, teams, players, target: 'a', nextTarget: 'c' } as unknown as RoomSnapshot;

  it('keeps a nomination the chooser may still make', () => {
    expect(withTeamAssignments(room, new Map([['b', 'team-1']]))?.nextTarget).toBe('c');
  });

  it('drops a nomination once the two share a team', () => {
    expect(withTeamAssignments(room, new Map([['c', 'team-1']]))?.nextTarget).toBeUndefined();
    expect(withTeamAssignments(room, new Map([['a', 'team-2']]))?.nextTarget).toBeUndefined();
  });

  it('is null when nobody changes team', () => {
    expect(withTeamAssignments(room, new Map([['a', 'team-1']]))).toBeNull();
  });
});

describe('canEditTeams', () => {
  const at = (phase: RoomSnapshot['phase'], finished = false) => ({ phase, teamMode: true, ...(finished ? { finalPodium: { finalStandings: [], mvp: null } } : {}) }) as unknown as RoomSnapshot;
  it('allows changes in the lobby and between rounds, not once the podium is decided', () => {
    expect(canEditTeams(at('LOBBY'))).toBe(true);
    expect(canEditTeams(at('ROUND_SUMMARY'))).toBe(true);
    expect(canEditTeams(at('QUESTION_ACTIVE'))).toBe(false);
    expect(canEditTeams(at('ROUND_SUMMARY', true))).toBe(false);
    expect(canEditTeams(at('FINAL_PODIUM', true))).toBe(false);
  });
});
