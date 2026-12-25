import { describe, expect, it } from 'vitest';
import { TEAM_PALETTE } from '../app/constants';
import { makeTeams } from '../app/teams';
import { buildResultsExport } from '../game/resultsReport';
import { DEFAULT_DEMO_QUIZ, type RoomSnapshot } from '../domain';
import { teamLabel } from './teamNames';

describe('teamLabel', () => {
  it('translates every palette name and follows the locale', () => {
    for (const entry of TEAM_PALETTE) {
      expect(teamLabel(entry, 'en')).toBeTruthy();
      expect(teamLabel(entry, 'pl')).toBeTruthy();
    }
    const [first] = makeTeams(1);
    expect(teamLabel(first, 'en')).toBe('Teal Dolphins');
    expect(teamLabel(first, 'pl')).toBe('Turkusowe Delfiny');
  });
  it('falls back to the stored name for unknown teams', () => {
    expect(teamLabel({ name: 'Custom' }, 'pl')).toBe('Custom');
    expect(teamLabel(undefined, 'pl')).toBeUndefined();
  });
  it('localizes team names in the results export', () => {
    const teams = makeTeams(2);
    const snapshot = { phase: 'FINAL_PODIUM', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, teamMode: true, teams,
      players: [
        { id: 'a', token: 't', nickname: 'Ala', score: 1, connected: true, correctAnswers: 1, reactionMs: 0, teamId: teams[1].id },
        { id: 'b', token: 'u', nickname: 'Bob', score: 0, connected: true, correctAnswers: 0, reactionMs: 0, teamId: teams[0].id },
      ] } as unknown as RoomSnapshot;
    const pl = buildResultsExport(snapshot, new Date(0), 'pl');
    expect(pl.players[0].team).toBe('Czerwone Lisy');
    expect(pl.teams.map((team) => team.name)).toContain('Turkusowe Delfiny');
    expect(buildResultsExport(snapshot, new Date(0), 'en').players[0].team).toBe('Red Foxes');
  });
});
