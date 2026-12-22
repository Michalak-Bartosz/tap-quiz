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
    const [jade] = makeTeams(1);
    expect(teamLabel(jade, 'en')).toBe('Jade');
    expect(teamLabel(jade, 'pl')).toBe('Jadeit');
  });
  it('falls back to the stored name for unknown teams', () => {
    expect(teamLabel({ name: 'Custom' }, 'pl')).toBe('Custom');
    expect(teamLabel(undefined, 'pl')).toBeUndefined();
  });
  it('localizes team names in the results export', () => {
    const teams = makeTeams(2);
    const snapshot = { phase: 'FINAL_PODIUM', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, teamMode: true, teams,
      players: [{ id: 'a', token: 't', nickname: 'Ala', score: 1, connected: true, correctAnswers: 1, reactionMs: 0, teamId: teams[1].id }] } as unknown as RoomSnapshot;
    const pl = buildResultsExport(snapshot, new Date(0), 'pl');
    expect(pl.players[0].team).toBe('Koral');
    expect(pl.teams.map((team) => team.name)).toContain('Jadeit');
    expect(buildResultsExport(snapshot, new Date(0), 'en').players[0].team).toBe('Coral');
  });
});
