import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { makeTeams } from '../app/teams';
import { admitPlayer, withJoinedPlayer, withPlayerAnswer } from './hostJoin';

const person = (id: string, nickname: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const lobby = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0, ...extra,
});

describe('admitPlayer with Room options', () => {
  const withOptions = (extra: Partial<NonNullable<RoomSnapshot['options']>>, snapshot: Partial<RoomSnapshot> = {}) =>
    lobby({ options: { ...DEFAULT_ROOM_OPTIONS, ...extra }, ...snapshot });
  it('enforces the player limit, counting pending requests', () => {
    const snapshot = withOptions({ maxPlayers: 2 }, { players: [person('1', 'Ada')], pendingJoins: [{ id: 'p', nickname: 'Bea' }] });
    expect(admitPlayer(snapshot, { type: 'JOIN', nickname: 'Cy' })).toMatchObject({ errorCode: 'ROOM_FULL' });
  });
  it('lets a disconnected lobby Player rejoin a full Room under their own name', () => {
    const snapshot = withOptions({ maxPlayers: 2 }, { players: [person('1', 'Ada'), person('2', 'Bea', { connected: false })] });
    expect(admitPlayer(snapshot, { type: 'JOIN', nickname: 'bea' }).ok).toBe(true);
    expect(admitPlayer(snapshot, { type: 'JOIN', nickname: 'Cy' })).toMatchObject({ errorCode: 'ROOM_FULL' });
  });
  it('allows late joining only when the lock is off', () => {
    expect(admitPlayer(withOptions({ lockJoinAfterStart: false }, { phase: 'QUESTION_ACTIVE' }), { type: 'JOIN', nickname: 'Bob' }).ok).toBe(true);
    expect(admitPlayer(withOptions({ lockJoinAfterStart: false }, { phase: 'FINAL_PODIUM' }), { type: 'JOIN', nickname: 'Bob' })).toMatchObject({ errorCode: 'LOBBY_LOCKED' });
  });
  it('allows duplicate nicknames when uniqueness is off', () => {
    const snapshot = withOptions({ uniqueNicknames: false }, { players: [person('1', 'Ada')] });
    expect(admitPlayer(snapshot, { type: 'JOIN', nickname: 'ada' }).ok).toBe(true);
  });
  it('rejects offensive nicknames only when the filter is on', () => {
    expect(admitPlayer(withOptions({ profanityFilter: true }), { type: 'JOIN', nickname: 'kurwa' })).toMatchObject({ errorCode: 'NICK_PROFANITY' });
    expect(admitPlayer(withOptions({}), { type: 'JOIN', nickname: 'kurwa' }).ok).toBe(true);
  });
});

describe('joining a team game with lives', () => {
  const teams = makeTeams(3);
  const game = (assignment: 'AUTO' | 'MANUAL') => lobby({
    phase: 'QUESTION_ACTIVE', teamMode: true, teams, teamAssignment: assignment,
    options: { ...DEFAULT_ROOM_OPTIONS, lives: 2, lockJoinAfterStart: false },
    players: [person('1', 'Ada', { teamId: teams[0].id, lives: 0 }), person('2', 'Bea', { teamId: teams[1].id, lives: 1 }),
      person('3', 'Cy', { teamId: teams[1].id, lives: 1 }), person('4', 'Dee', { teamId: teams[2].id, lives: 2 }), person('5', 'Eve', { teamId: teams[2].id, lives: 2 })],
  });
  it('takes a newcomer to an eliminated team as out from the start, so they cannot answer or buzz in', () => {
    const decision = admitPlayer(game('MANUAL'), { type: 'JOIN', nickname: 'Fay', selectedTeamId: teams[0].id });
    expect(decision.ok && decision.player.lives).toBe(0);
    const alive = admitPlayer(game('MANUAL'), { type: 'JOIN', nickname: 'Gil', selectedTeamId: teams[1].id });
    expect(alive.ok && alive.player.lives).toBeUndefined();
  });
  it('leaves the lives unset between questions, where a correction can still give the team one back', () => {
    const decision = admitPlayer({ ...game('MANUAL'), phase: 'ROUND_SUMMARY' }, { type: 'JOIN', nickname: 'Fay', selectedTeamId: teams[0].id });
    expect(decision.ok && decision.player.lives).toBeUndefined();
  });
  it('puts a newcomer into the smallest team that still plays', () => {
    const decision = admitPlayer(game('AUTO'), { type: 'JOIN', nickname: 'Fay' });
    expect(decision.ok && decision.player.teamId).toBe(teams[1].id);
  });
});

describe('admitPlayer', () => {
  it('admits a new Player with a trimmed name', () => {
    const decision = admitPlayer(lobby(), { type: 'JOIN', nickname: '  Ada ' });
    expect(decision.ok && decision.player.nickname).toBe('Ada');
  });
  it('rejects duplicate names case-insensitively', () => {
    const decision = admitPlayer(lobby({ players: [person('1', 'Ada')] }), { type: 'JOIN', nickname: 'ada' });
    expect(decision).toMatchObject({ ok: false, errorCode: 'NICK_DUPLICATE' });
  });
  it('locks the lobby once the game started', () => {
    expect(admitPlayer(lobby({ phase: 'QUESTION_ACTIVE' }), { type: 'JOIN', nickname: 'Bob' })).toMatchObject({ errorCode: 'LOBBY_LOCKED' });
  });
  it('reconnects by token and rejects unknown tokens', () => {
    const snapshot = lobby({ players: [person('1', 'Ada', { connected: false })] });
    expect(admitPlayer(snapshot, { type: 'RECONNECT', sessionToken: 't-1' })).toMatchObject({ ok: true, player: { id: '1', connected: true } });
    expect(admitPlayer(snapshot, { type: 'RECONNECT', sessionToken: 'nope' })).toMatchObject({ errorCode: 'SESSION_NOT_FOUND' });
  });
  it('requires a valid team in manual team Rooms and balances automatic ones', () => {
    const teams = [{ id: 'a', name: 'A', color: '#000' }, { id: 'b', name: 'B', color: '#111' }];
    const manual = lobby({ teamMode: true, teams, teamAssignment: 'MANUAL' });
    expect(admitPlayer(manual, { type: 'JOIN', nickname: 'Bob' })).toMatchObject({ errorCode: 'TEAM_SELECTION_REQUIRED', closeAfterSend: false });
    // Any team may be picked: sizes may differ, a team scores each question by those who played it.
    const crowded = { ...manual, players: [person('1', 'Ada', { teamId: 'a' }), person('2', 'Cy', { teamId: 'a' })] };
    expect(admitPlayer(crowded, { type: 'JOIN', nickname: 'Bob', selectedTeamId: 'a' })).toMatchObject({ ok: true, player: { teamId: 'a' } });
    const auto = lobby({ teamMode: true, teams, players: [person('1', 'Ada', { teamId: 'a' })] });
    expect(admitPlayer(auto, { type: 'JOIN', nickname: 'Bob' })).toMatchObject({ ok: true, player: { teamId: 'b' } });
  });
});

describe('withPlayerAnswer', () => {
  it('records the answer and counts it', () => {
    const ada = person('1', 'Ada');
    const next = withPlayerAnswer(lobby({ phase: 'QUESTION_ACTIVE', players: [ada] }), ada, 2, 1234);
    expect(next.answers?.['t-1']).toMatchObject({ selectedOption: 2, timestamp: 1234, answeredDuringAudioClip: false });
    expect(next.players[0].lastAnswer).toBe(2);
    expect(next.roundAnswers).toBe(1);
  });
  it('times an answer during the clip like any other when the clock runs from the start of the clip', () => {
    const ada = person('1', 'Ada');
    const clipQuiz = { ...DEFAULT_DEMO_QUIZ, questions: DEFAULT_DEMO_QUIZ.questions.map((question, index) => index === 0
      ? { ...question, audioSourceType: 'url' as const, answerFromClipStart: true } : question) };
    const classic = withPlayerAnswer(lobby({ phase: 'QUESTION_ACTIVE', audioClipActive: true, players: [ada], quiz: DEFAULT_DEMO_QUIZ }), ada, 1, 5);
    const fromStart = withPlayerAnswer(lobby({ phase: 'QUESTION_ACTIVE', audioClipActive: true, players: [ada], quiz: clipQuiz }), ada, 1, 5);
    expect(classic.answers?.['t-1'].answeredDuringAudioClip).toBe(true);
    expect(fromStart.answers?.['t-1'].answeredDuringAudioClip).toBe(false);
  });
});

describe('admitPlayer after the last question', () => {
  it('stays closed once the final podium is fixed, even when late joining is allowed', () => {
    const snapshot = lobby({
      phase: 'ROUND_SUMMARY',
      options: { ...DEFAULT_ROOM_OPTIONS, lockJoinAfterStart: false },
      finalPodium: { finalStandings: [], mvp: null },
    });
    expect(admitPlayer(snapshot, { type: 'JOIN', nickname: 'Late' })).toMatchObject({ ok: false, errorCode: 'LOBBY_LOCKED' });
    expect(admitPlayer({ ...snapshot, finalPodium: undefined }, { type: 'JOIN', nickname: 'Late' }).ok).toBe(true);
  });
});

describe('lobby ghosts', () => {
  it('lets a Player reclaim a name held by a disconnected lobby entry, and replaces the ghost', () => {
    const snapshot = lobby({ players: [person('1', 'Ada', { connected: false }), person('2', 'Bea')] });
    const decision = admitPlayer(snapshot, { type: 'JOIN', nickname: 'ada' });
    expect(decision.ok).toBe(true);
    if (!decision.ok) return;
    expect(withJoinedPlayer(snapshot, decision.player).map((entry) => entry.nickname)).toEqual(['Bea', 'ada']);
  });
  it('still blocks a name held by a connected Player, or by a disconnected one once the game started', () => {
    expect(admitPlayer(lobby({ players: [person('1', 'Ada')] }), { type: 'JOIN', nickname: 'ada' })).toMatchObject({ errorCode: 'NICK_DUPLICATE' });
    const started = lobby({ phase: 'QUESTION_ACTIVE', players: [person('1', 'Ada', { connected: false })],
      options: { ...DEFAULT_ROOM_OPTIONS, lockJoinAfterStart: false } });
    expect(admitPlayer(started, { type: 'JOIN', nickname: 'ada' })).toMatchObject({ errorCode: 'NICK_DUPLICATE' });
  });
});
