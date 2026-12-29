import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { removeRoomPlayer } from '../game/roomSnapshots';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { initialHostSnapshot, reconfiguredSnapshot, rematchSnapshot, screenForPhase, snapshotWithoutPlayer } from './hostRoomState';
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
  it.each(['LOBBY', 'QUESTION_ACTIVE'] as const)('forgets requests to join whose connections are gone (%s)', (phase) => {
    const saved = { snapshot: { ...room, phase, pendingJoins: [{ id: 'p3', nickname: 'Cat' }] }, lastActiveTimestamp: 1 } as SavedHostSession;
    expect(initialHostSnapshot(saved, settings).pendingJoins).toEqual([]);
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

describe('rematchSnapshot', () => {
  it('counts the games, so that a phone can tell a new question from the same number of the last game', () => {
    const second = rematchSnapshot({ ...room, phase: 'FINAL_PODIUM' });
    expect(second.game).toBe(1);
    expect(rematchSnapshot({ ...second, phase: 'FINAL_PODIUM' }).game).toBe(2);
  });

  it('does not carry over a Player who left at the podium', () => {
    const finished = { ...room, phase: 'FINAL_PODIUM' as const, finalPodium: { finalStandings: [], mvp: null } };
    const left = removeRoomPlayer(finished, 'p2');
    expect(left.players).toHaveLength(2);
    expect(rematchSnapshot(left).players.map((person) => person.id)).toEqual(['p1']);
  });

  it('returns to the lobby with the same Players on a clean score sheet', () => {
    const finished = {
      ...room,
      phase: 'FINAL_PODIUM' as const,
      questionIndex: 2,
      endsAt: 5,
      correctOptionIndex: 1,
      podiumReadyEmitted: true,
      finalPodium: { finalStandings: [], mvp: null },
      history: [{ questionIndex: 0, results: [] }],
      answers: { t1: { selectedOption: 1, timestamp: 1, answeredDuringAudioClip: false } },
      players: [{ id: 'p1', token: 't1', nickname: 'Ola', score: 900, rank: 1, connected: true, teamId: 'a', correctAnswers: 2, reactionMs: 40, lives: 1, streak: 2, prevRank: 2, lastCorrect: true, roundScore: 400, teamPoints: 450 }],
    };
    const again = rematchSnapshot(finished);
    expect(again).toMatchObject({ phase: 'LOBBY', questionIndex: 0, roundAnswers: 0, answers: {}, history: [], podiumReadyEmitted: false });
    expect(again.finalPodium).toBeUndefined();
    expect(again.endsAt).toBeUndefined();
    expect(again.players).toEqual([{ id: 'p1', token: 't1', nickname: 'Ola', connected: true, teamId: 'a', score: 0, correctAnswers: 0, reactionMs: 0 }]);
  });
});

describe('reconfiguredSnapshot', () => {
  const lobby: RoomSnapshot = { ...room, phase: 'LOBBY', answers: {}, roundAnswers: 0 };
  const settings = {
    quiz: DEFAULT_DEMO_QUIZ, roomLanguage: 'en' as const, teamCount: 2, teamMode: false, teamAssignment: 'AUTO' as const,
    scoringMode: 'FIXED' as const, options: DEFAULT_ROOM_OPTIONS, playerLanguage: 'ROOM' as const,
  };
  const teamsOf = (snapshot: RoomSnapshot) => snapshot.players.map((person) => person.teamId);

  it('takes the new quiz and rules and keeps the Players', () => {
    const quiz = { ...DEFAULT_DEMO_QUIZ, id: 'other', title: 'Other' };
    const next = reconfiguredSnapshot(lobby, { ...settings, quiz });
    expect(next).toMatchObject({ phase: 'LOBBY', questionIndex: 0, scoringMode: 'FIXED', playerLanguage: 'ROOM', roomLanguage: 'en', quiz: { id: 'other' } });
    expect(next.players).toEqual(lobby.players);
  });
  it('spreads the Players over new teams and forgets the teams of a solo game', () => {
    const teamed = reconfiguredSnapshot(lobby, { ...settings, teamMode: true });
    expect(teamed.teams).toHaveLength(2);
    expect(teamsOf(teamed)).toEqual(['team-1', 'team-2']);
    const solo = reconfiguredSnapshot(teamed, settings);
    expect(solo.teams).toEqual([]);
    expect(solo.players.every((person) => !('teamId' in person))).toBe(true);
  });
  it('leaves Players in the team they have when it stays', () => {
    const both = reconfiguredSnapshot(lobby, { ...settings, teamMode: true, teamCount: 3 });
    const together = { ...both, players: both.players.map((person) => ({ ...person, teamId: 'team-3' })) };
    expect(teamsOf(reconfiguredSnapshot(together, { ...settings, teamMode: true, teamCount: 3 }))).toEqual(['team-3', 'team-3']);
    expect(teamsOf(reconfiguredSnapshot(together, { ...settings, teamMode: true, teamCount: 2 }))).toEqual(['team-1', 'team-2']);
  });
  it('does not touch a game that is being played', () => {
    expect(reconfiguredSnapshot(room, settings)).toBe(room);
  });
});
