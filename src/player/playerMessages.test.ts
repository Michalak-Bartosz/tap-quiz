import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type PlayerRoomSnapshot, type RoomSnapshot } from '../domain';
import { toPlayerSnapshot } from '../game/roomSnapshots';
import * as transport from '../net/transport';
import * as storage from '../app/storage';
import { handlePlayerMessage, type PlayerMessageContext } from './playerMessages';
import type { SavedPlayerSession, WireMessage } from '../app/types';

vi.mock('../app/storage', () => ({
  clearPlayerSession: vi.fn(),
  persistPlayerSnapshot: vi.fn(),
  readSavedFinalSnapshot: vi.fn(() => null),
  readSavedPlayer: vi.fn(() => null),
  rememberNickname: vi.fn(),
  writePlayerSession: vi.fn(),
}));
vi.mock('../app/roomUrl', () => ({ clearRoomAccessFromUrl: vi.fn() }));
vi.mock('../net/transport', async (importOriginal) => ({ ...(await importOriginal<typeof transport>()), sendSecure: vi.fn() }));

const player: Player = { id: 'p1', token: 'tok', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const room = (phase: RoomSnapshot['phase']): RoomSnapshot => ({
  phase, quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [player], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
  ...(phase === 'QUESTION_ACTIVE' ? { startTime: 1000, endsAt: 21000, answerWindowStartTime: 1000 } : {}),
});
const snapshotFor = (phase: RoomSnapshot['phase']): PlayerRoomSnapshot => toPlayerSnapshot(room(phase), 'tok')!;

function setup(extra: Partial<PlayerMessageContext> = {}) {
  const calls = {
    setSnapshot: vi.fn(), setScreen: vi.fn(), setJoinError: vi.fn(), setJoinPending: vi.fn(), setPlayerBusy: vi.fn(),
    setPlayerConnectionState: vi.fn(), setSelectedOption: vi.fn(), setSelectedText: vi.fn(), setPlayerToken: vi.fn(),
    setSavedPlayerAtStart: vi.fn(), setJoinTeams: vi.fn(), setJoinTeamCounts: vi.fn(), setSelectedTeamId: vi.fn(),
    setPlayerError: vi.fn(), setTeamChangeError: vi.fn(), setTeamChangeBusy: vi.fn(), setNotice: vi.fn(),
    clearRejectedPlayerSession: vi.fn(), commitPendingRound: vi.fn(), retryPlayerConnection: vi.fn(), clearHandshakeTimer: vi.fn(),
  };
  const peerDestroy = vi.fn();
  const connection = { close: vi.fn() };
  const runtime = { peer: { id: 'peer-1', destroy: peerDestroy } };
  const context = {
    ...calls,
    screen: 'join',
    pendingRoundRef: { current: null }, playerRef: { current: runtime }, teamChangeTimerRef: { current: null },
    clockOffsetRef: { current: 0 }, playerReconnectEnabledRef: { current: true }, reconnectAttemptsRef: { current: 3 },
    existingSession: null, connection, peer: runtime.peer, runtime, key: null, keyText: 'key', id: 'room-1' ,
    t: (key: string) => key,
    ...extra,
  } as unknown as PlayerMessageContext;
  return { context, calls, connection, runtime, peerDestroy };
}
const send = (context: PlayerMessageContext, message: Record<string, unknown>) => handlePlayerMessage(context, message as WireMessage);

beforeEach(() => {
  vi.stubGlobal('window', { clearTimeout: vi.fn() });
  vi.stubGlobal('sessionStorage', { removeItem: vi.fn() });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(storage.readSavedPlayer).mockReturnValue(null);
  vi.mocked(storage.readSavedFinalSnapshot).mockReturnValue(null);
});

describe('a join the Host still holds', () => {
  const pending = { roomId: 'room-1', token: '', pendingJoin: true };
  it.each([
    ['the approval queue', { type: 'JOIN_PENDING' }],
    ['the team choice', { type: 'JOIN_ACK', success: false, errorCode: 'TEAM_SELECTION_REQUIRED', roomConfig: { teams: [{ id: 't1', name: 'Red', color: '#f00' }] } }],
  ])('is marked so a reload goes on waiting: %s', (_name, message) => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue(pending);
    send(setup().context, message);
    expect(storage.writePlayerSession).toHaveBeenCalledWith({ ...pending, awaitingHost: true });
  });
  it('is unmarked when the Host refuses it', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ ...pending, awaitingHost: true });
    send(setup().context, { type: 'JOIN_ACK', success: false, errorCode: 'JOIN_REJECTED' });
    expect(storage.writePlayerSession).toHaveBeenCalledWith({ ...pending, awaitingHost: false });
  });
});

describe('join handshake', () => {
  it('shows the approval wait for JOIN_PENDING', () => {
    const { context, calls } = setup();
    send(context, { type: 'JOIN_PENDING' });
    expect(calls.setJoinPending).toHaveBeenCalledWith(true);
    expect(calls.clearHandshakeTimer).toHaveBeenCalled();
  });

  it('accepts a successful JOIN_ACK, saves the session and opens the lobby', () => {
    const { context, calls } = setup();
    send(context, { type: 'JOIN_ACK', success: true, sessionToken: 'tok', playerSnapshot: snapshotFor('LOBBY') });
    expect(storage.writePlayerSession).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'room-1', token: 'tok', nickname: 'Ada', pendingJoin: false }));
    expect(storage.rememberNickname).toHaveBeenCalledWith('Ada');
    expect(calls.setPlayerToken).toHaveBeenCalledWith('tok');
    expect(calls.setScreen).toHaveBeenCalledWith('playerLobby');
    expect(calls.setPlayerConnectionState).toHaveBeenCalledWith('connected');
    expect(context.reconnectAttemptsRef.current).toBe(0);
  });

  it('ignores a JOIN_ACK whose snapshot is malformed', () => {
    const { context, calls } = setup();
    send(context, { type: 'JOIN_ACK', success: true, playerSnapshot: { phase: 'LOBBY' } });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
    expect(storage.writePlayerSession).not.toHaveBeenCalled();
  });

  it('keeps the earlier result screen when a rejoin lands on the final podium of a game still being replayed', () => {
    const earlier = { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [] }, uiPhase: 'ROUND_RESULT' } as unknown as PlayerRoomSnapshot;
    const existingSession = { roomId: 'room-1', token: 'tok', playerSnapshot: earlier } as SavedPlayerSession;
    const { context, calls } = setup({ existingSession });
    send(context, { type: 'JOIN_ACK', success: true, playerSnapshot: snapshotFor('FINAL_PODIUM') });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ phase: 'ROUND_SUMMARY' }));
    expect(calls.setScreen).toHaveBeenCalledWith('playerResult');
  });

  it('keeps a Player who opened the podium on it while the Host still shows the last result', () => {
    const finished = { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [], mvp: null } } as unknown as PlayerRoomSnapshot;
    const existingSession = { roomId: 'room-1', token: 'tok', playerSnapshot: snapshotFor('FINAL_PODIUM'), finalPodiumSnapshot: snapshotFor('FINAL_PODIUM') } as SavedPlayerSession;
    const { context, calls } = setup({ existingSession });
    send(context, { type: 'JOIN_ACK', success: true, playerSnapshot: finished });
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
    expect(storage.writePlayerSession).toHaveBeenCalledWith(expect.objectContaining({ finalPodiumSnapshot: expect.objectContaining({ phase: 'FINAL_PODIUM' }) }));
  });

  it('forgets an opened podium when the rejoin lands in a new game', () => {
    const existingSession = { roomId: 'room-1', token: 'tok', finalPodiumSnapshot: snapshotFor('FINAL_PODIUM') } as SavedPlayerSession;
    const { context, calls } = setup({ existingSession });
    send(context, { type: 'JOIN_ACK', success: true, playerSnapshot: snapshotFor('LOBBY') });
    expect(calls.setScreen).toHaveBeenCalledWith('playerLobby');
    expect(vi.mocked(storage.writePlayerSession).mock.lastCall?.[0]).not.toHaveProperty('finalPodiumSnapshot');
  });

  it('closes the connection on a fatal JOIN_ACK failure', () => {
    const { context, calls, connection, peerDestroy } = setup();
    send(context, { type: 'JOIN_ACK', success: false, errorCode: 'ROOM_FULL' });
    expect(calls.setJoinError).toHaveBeenCalledWith({ kind: 'protocol', code: 'ROOM_FULL' });
    expect(calls.clearRejectedPlayerSession).toHaveBeenCalledWith('ROOM_FULL', false);
    expect(connection.close).toHaveBeenCalled();
    expect(peerDestroy).toHaveBeenCalled();
    expect(context.playerRef.current).toBeNull();
  });

  it('retries on a retryable failure instead of dropping the session', () => {
    const { context, calls, connection } = setup();
    send(context, { type: 'JOIN_ACK', success: false, errorCode: 'BUSY', retryable: true });
    expect(calls.retryPlayerConnection).toHaveBeenCalled();
    expect(calls.clearRejectedPlayerSession).not.toHaveBeenCalled();
    expect(connection.close).toHaveBeenCalled();
  });

  it('asks for a team when the Host requires one, keeping valid teams and counts only', () => {
    const { context, calls, connection } = setup();
    send(context, {
      type: 'JOIN_ACK', success: false, errorCode: 'TEAM_SELECTION_REQUIRED',
      roomConfig: {
        teams: [{ id: 't1', name: 'Jade', color: '#0f0' }, { id: 't2' }, null],
        teamCounts: [{ teamId: 't1', count: 2 }, { teamId: 't2', count: -1 }, { teamId: 3, count: 1 }],
      },
    });
    expect(calls.setJoinTeams).toHaveBeenCalledWith([{ id: 't1', name: 'Jade', color: '#0f0' }]);
    expect(calls.setJoinTeamCounts).toHaveBeenCalledWith({ t1: 2 });
    expect(calls.setSelectedTeamId).toHaveBeenCalledWith('');
    expect(connection.close).not.toHaveBeenCalled();
  });

  it('defaults an unspecified failure to SESSION_NOT_FOUND', () => {
    const { context, calls } = setup();
    send(context, { type: 'JOIN_ACK', success: false });
    expect(calls.setJoinError).toHaveBeenCalledWith({ kind: 'protocol', code: 'SESSION_NOT_FOUND' });
  });
});

describe('ERROR', () => {
  it('drops the session and the connection', () => {
    const { context, calls, connection } = setup();
    send(context, { type: 'ERROR', code: 'NOPE' });
    expect(calls.clearRejectedPlayerSession).toHaveBeenCalledWith('NOPE');
    expect(connection.close).toHaveBeenCalled();
    expect(calls.setPlayerConnectionState).toHaveBeenCalledWith('disconnected');
  });
});

describe('STATE', () => {
  it('stores the snapshot and switches screen to the phase', () => {
    const { context, calls } = setup();
    send(context, { type: 'STATE', snapshot: snapshotFor('QUESTION_ACTIVE') });
    expect(storage.persistPlayerSnapshot).toHaveBeenCalled();
    expect(calls.setSnapshot).toHaveBeenCalled();
    expect(calls.setScreen).toHaveBeenCalledWith('answering');
    expect(calls.setPlayerConnectionState).toHaveBeenCalledWith('connected');
  });
  it('shows reconnecting while this Player is marked disconnected', () => {
    const { context, calls } = setup();
    const offline = { ...snapshotFor('LOBBY'), self: { ...snapshotFor('LOBBY').self, connected: false } };
    send(context, { type: 'STATE', snapshot: offline });
    expect(calls.setPlayerConnectionState).toHaveBeenCalledWith('reconnecting');
  });
  it('ignores a malformed snapshot', () => {
    const { context, calls } = setup();
    send(context, { type: 'STATE', snapshot: { nope: true } });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('defers the round summary to the pending round commit', () => {
    const { context, calls } = setup();
    send(context, { type: 'STATE', snapshot: snapshotFor('ROUND_SUMMARY') });
    expect(context.pendingRoundRef.current).toMatchObject({ questionIndex: 0 });
    expect(calls.commitPendingRound).toHaveBeenCalled();
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('clears a stale pending round when a different question starts', () => {
    const { context } = setup({ pendingRoundRef: { current: { questionIndex: 4 } } } as never);
    send(context, { type: 'STATE', snapshot: snapshotFor('QUESTION_ACTIVE') });
    expect(context.pendingRoundRef.current).toBeNull();
  });
  it('does not send a Player back from the podium when the last result is sent again', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', finalPodiumSnapshot: snapshotFor('FINAL_PODIUM') } as SavedPlayerSession);
    const { context, calls } = setup({ screen: 'playerPodium' });
    send(context, { type: 'STATE', snapshot: { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [], mvp: null } } });
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
    expect(calls.commitPendingRound).not.toHaveBeenCalled();
    expect(storage.persistPlayerSnapshot).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'FINAL_PODIUM' }), true);
  });
  it('does not jump from the round result to the podium before the Player saw their result', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', playerSnapshot: { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [] } } } as unknown as SavedPlayerSession);
    const { context, calls } = setup({ screen: 'playerResult' });
    send(context, { type: 'STATE', snapshot: snapshotFor('FINAL_PODIUM') });
    expect(calls.setScreen).toHaveBeenCalledWith('playerResult');
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ phase: 'ROUND_SUMMARY' }));
  });
});

describe('question timing', () => {
  const active = () => ({ ...snapshotFor('QUESTION_ACTIVE'), clipPending: false, audioClipActive: false });
  const optionsCount = () => DEFAULT_DEMO_QUIZ.questions[0].options.length;
  const start = { type: 'QUESTION_START', questionIndex: 0, timeLimit: 15, startTime: 5000 };

  it('applies the announced timing to the saved snapshot', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: active() } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { ...start, optionsCount: optionsCount() });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ startTime: 5000, endsAt: 20000 }));
    expect(storage.persistPlayerSnapshot).toHaveBeenCalled();
  });
  it('rejects timing that announces a different number of options', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: active() } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { ...start, optionsCount: optionsCount() + 3 });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('ignores timing for another question or without a saved snapshot', () => {
    const { context, calls } = setup();
    send(context, { ...start, optionsCount: optionsCount() });
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: active() } as unknown as SavedPlayerSession);
    send(context, { ...start, questionIndex: 5, optionsCount: optionsCount() });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('ignores timing while an audio clip is still playing', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: { ...active(), audioClipActive: true } } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { ...start, optionsCount: optionsCount() });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('opens the answer window when the clip ends', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: { ...active(), audioClipActive: true, clipPending: true } } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'AUDIO_CLIP_ENDED', questionIndex: 0, answerWindowStartTime: 7000, timeLimit: 10 });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ answerWindowStartTime: 7000, endsAt: 17000, audioClipActive: false, clipPending: false }));
  });
  it('takes the end of the window from the Host when the clock ran from the start of the clip', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: { ...active(), audioClipActive: true } } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'AUDIO_CLIP_ENDED', questionIndex: 0, answerWindowStartTime: 1000, timeLimit: 10, endsAt: 41000 });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ answerWindowStartTime: 1000, endsAt: 41000, audioClipActive: false }));
  });
});

describe('teams', () => {
  it('updates the Player team and standing', () => {
    const base = { ...snapshotFor('LOBBY'), teams: [{ id: 't1', name: 'Old', color: '#111' }] };
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: base } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'TEAM_ASSIGNMENT_UPDATE', teamId: 't1', teamName: 'New', teamColor: '#222', teamScore: 7, teamRank: 2 });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      teams: [{ id: 't1', name: 'New', color: '#222' }],
      teamInfo: { teamId: 't1', teamName: 'New', teamColor: '#222', teamScore: 7, teamRank: 2 },
    }));
  });
  it('ignores a team update without a saved snapshot', () => {
    const { context, calls } = setup();
    send(context, { type: 'TEAM_ASSIGNMENT_UPDATE', teamId: 't1', teamName: 'N', teamColor: '#222' });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
  it('refreshes the team counts and keeps the selection while its team exists, however big it grew', () => {
    const { context, calls } = setup();
    send(context, { type: 'TEAM_COUNTS', teams: [{ id: 'a', name: 'A', color: '#1' }, { id: 'b', name: 'B', color: '#2' }], teamCounts: [{ teamId: 'a', count: 0 }, { teamId: 'b', count: 5 }] });
    expect(calls.setJoinTeamCounts).toHaveBeenCalledWith({ a: 0, b: 5 });
    const updater = calls.setSelectedTeamId.mock.calls[0][0] as (current: string) => string;
    expect(updater('a')).toBe('a');
    expect(updater('b')).toBe('b');
    expect(updater('gone')).toBe('');
  });
  it('shows the right error when a team change is refused', () => {
    const timer = { current: 12 as number | null };
    const { context, calls } = setup({ teamChangeTimerRef: timer } as never);
    send(context, { type: 'TEAM_CHANGE_ACK', success: false, errorCode: 'LOBBY_LOCKED' });
    expect(calls.setTeamChangeError).toHaveBeenLastCalledWith({ kind: 'protocol', code: 'LOBBY_LOCKED' });
    expect(timer.current).toBeNull();
    send(context, { type: 'TEAM_CHANGE_ACK', success: false });
    expect(calls.setTeamChangeError).toHaveBeenLastCalledWith({ kind: 'copy', key: 'teamAssignmentUnavailable' });
    send(context, { type: 'TEAM_CHANGE_ACK', success: true });
    expect(calls.setTeamChangeError).toHaveBeenLastCalledWith(null);
    expect(calls.setTeamChangeBusy).toHaveBeenCalledWith(false);
  });
});

describe('round results', () => {
  it('records the time-up answer for the announced question', () => {
    const { context, calls } = setup();
    send(context, { type: 'TIME_UP', correctOption: 2, questionIndex: 3, correctText: 'Three' });
    expect(context.pendingRoundRef.current).toMatchObject({ questionIndex: 3, timeUp: 2, correctText: 'Three' });
    expect(calls.commitPendingRound).toHaveBeenCalled();
  });
  it('falls back to the pending question when the message names none, and gives up when nothing is known', () => {
    const { context, calls } = setup({ pendingRoundRef: { current: { questionIndex: 1 } } } as never);
    send(context, { type: 'TIME_UP', correctOption: 0 });
    expect(context.pendingRoundRef.current).toMatchObject({ questionIndex: 1, timeUp: 0 });
    const empty = setup();
    send(empty.context, { type: 'TIME_UP', correctOption: 0 });
    expect(empty.calls.commitPendingRound).not.toHaveBeenCalled();
    expect(calls.commitPendingRound).toHaveBeenCalledTimes(1);
  });
  it('stores a well-formed score update and ignores one with missing numbers', () => {
    const { context, calls } = setup();
    const update = { type: 'SCORE_UPDATE', phase: 'ROUND_SUMMARY', isCorrect: true, currentScore: 10, rank: 1, scoreGained: 10, correctAnswersCount: 1, totalQuestions: 5, questionIndex: 0 };
    send(context, update);
    expect(context.pendingRoundRef.current).toMatchObject({ questionIndex: 0, scoreUpdate: update });
    send(context, { ...update, rank: 1.5 });
    expect(calls.commitPendingRound).toHaveBeenCalledTimes(1);
  });
  it('puts the final podium on the saved snapshot', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: snapshotFor('FINAL_PODIUM') } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'PODIUM_READY', finalStandings: [], teamStandings: [], mvp: null });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ finalPodium: expect.anything() }));
  });
  it('ignores a malformed podium', () => {
    const { context, calls } = setup();
    send(context, { type: 'PODIUM_READY', finalStandings: [{ bogus: 1 }] });
    expect(calls.setSnapshot).not.toHaveBeenCalled();
  });
});

describe('answers and connection housekeeping', () => {
  it('tells the Player a late answer was rejected, only for the current question', () => {
    const snapshot = snapshotFor('QUESTION_ACTIVE');
    // The handler runs with the app state of the moment the connection was opened, so the question comes from the saved session.
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ playerSnapshot: snapshot } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'ANSWER_REJECTED', questionIndex: 4 });
    expect(calls.setNotice).not.toHaveBeenCalled();
    send(context, { type: 'ANSWER_REJECTED', questionIndex: snapshot.questionIndex });
    expect(calls.setSelectedOption).toHaveBeenCalledWith(null);
    expect(calls.setNotice).toHaveBeenCalledWith('answerTooLate', 'error');
  });
  it('answers a ping and smooths the clock offset', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { context } = setup();
    send(context, { type: 'PING', timestamp: 1400 });
    expect(context.clockOffsetRef.current).toBe(400);
    expect(transport.sendSecure).toHaveBeenCalledWith(context.connection, { type: 'PONG', timestamp: 1400 }, null, 'peer-1');
    send(context, { type: 'PING', timestamp: 1000 });
    expect(context.clockOffsetRef.current).toBe(300);
  });
  it('forgets the session and returns to the join screen when the Host ends the game early', () => {
    const { context, calls, peerDestroy } = setup();
    send(context, { type: 'SESSION_ENDED', reason: 'HOST_ENDED_EARLY' });
    expect(storage.clearPlayerSession).toHaveBeenCalled();
    expect(calls.setPlayerError).toHaveBeenCalledWith({ kind: 'protocol', code: 'HOST_ENDED_EARLY' });
    expect(calls.setScreen).toHaveBeenCalledWith('join');
    expect(context.playerReconnectEnabledRef.current).toBe(false);
    expect(peerDestroy).toHaveBeenCalled();
  });
  it('keeps the podium of a finished game when the Host closes the Room, without a token to reconnect with', () => {
    const finished = snapshotFor('FINAL_PODIUM');
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', playerSnapshot: finished });
    vi.mocked(storage.readSavedFinalSnapshot).mockReturnValue(finished);
    const { context, calls, peerDestroy } = setup();
    send(context, { type: 'SESSION_ENDED', reason: 'HOST_ENDED_EARLY' });
    expect(storage.clearPlayerSession).not.toHaveBeenCalled();
    expect(storage.writePlayerSession).toHaveBeenCalledWith(expect.objectContaining({ token: '', finalPodiumSnapshot: finished }));
    expect(calls.setPlayerToken).toHaveBeenCalledWith('');
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
    expect(calls.setPlayerError).not.toHaveBeenCalled();
    expect(context.playerReconnectEnabledRef.current).toBe(false);
    expect(peerDestroy).toHaveBeenCalled();
  });
  it('ignores other SESSION_ENDED reasons', () => {
    const { context, calls } = setup();
    send(context, { type: 'SESSION_ENDED', reason: 'OTHER' });
    expect(calls.setScreen).not.toHaveBeenCalled();
  });
  it('removes a kicked Player and clears the snapshot', () => {
    const { context, calls } = setup();
    send(context, { type: 'KICK' });
    expect(calls.setPlayerError).toHaveBeenCalledWith({ kind: 'protocol', code: 'PLAYER_KICKED' });
    expect(calls.setSnapshot).toHaveBeenCalledWith(null);
    expect(calls.setScreen).toHaveBeenCalledWith('join');
  });
});
