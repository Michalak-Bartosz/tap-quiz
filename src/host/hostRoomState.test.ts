import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { initialHostSnapshot, screenForPhase, snapshotWithoutPlayer } from './hostRoomState';
import type { SavedHostSession } from '../app/types';

const ada: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 5, connected: true, correctAnswers: 1, reactionMs: 0 };
const bea: Player = { ...ada, id: 'p2', token: 't2', nickname: 'Bea' };
const room: RoomSnapshot = {
  phase: 'QUESTION_ACTIVE', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [ada, bea], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 1, answers: { t1: { selectedOption: 0, timestamp: 1 } as never },
};

describe('initialHostSnapshot', () => {
  const settings = { quiz: DEFAULT_DEMO_QUIZ, roomLanguage: 'AUTO' as never, teamCount: 3, teamMode: true, teamAssignment: 'AUTO' as const, scoringMode: 'DYNAMIC' as const, options: {} as never, playerLanguage: 'OWN' as const };
  it('opens a fresh lobby with the chosen teams', () => {
    const snapshot = initialHostSnapshot(undefined, settings);
    expect(snapshot).toMatchObject({ phase: 'LOBBY', questionIndex: 0, players: [], roundAnswers: 0, teamMode: true });
    expect(snapshot.teams).toHaveLength(3);
  });
  it('restores a saved room with every Player offline and a running clip pending', () => {
    const saved = { snapshot: { ...room, audioClipActive: true } } as SavedHostSession;
    const snapshot = initialHostSnapshot(saved, settings);
    expect(snapshot.players.every((person) => !person.connected)).toBe(true);
    expect(snapshot).toMatchObject({ audioClipActive: false, clipPending: true });
  });
});

describe('snapshotWithoutPlayer', () => {
  it('drops the Player and their answer', () => {
    const next = snapshotWithoutPlayer(room, 'p1');
    expect(next.players.map((person) => person.id)).toEqual(['p2']);
    expect(next.answers).toEqual({});
    expect(next.roundAnswers).toBe(0);
  });
  it('leaves the room alone for an unknown Player', () => {
    expect(snapshotWithoutPlayer(room, 'nobody').players).toHaveLength(2);
  });
});

describe('screenForPhase', () => {
  it('maps phases to Host screens', () => {
    expect(screenForPhase('LOBBY')).toBe('lobby');
    expect(screenForPhase('ROUND_SUMMARY')).toBe('summary');
    expect(screenForPhase('FINAL_PODIUM')).toBe('podium');
    expect(screenForPhase('QUESTION_ACTIVE')).toBe('question');
  });
});
