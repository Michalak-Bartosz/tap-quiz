import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type PlayerRoomSnapshot, type RoomSnapshot } from '../domain';
import { toPlayerSnapshot } from '../game/roomSnapshots';
import * as transport from '../net/transport';
import * as storage from '../app/storage';
import { handlePlayerMessage, type PlayerMessageContext } from './playerMessages';
import { clearUnconfirmedAnswer, rememberUnconfirmedAnswer } from './unconfirmedAnswer';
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
    clearRejectedPlayerSession: vi.fn(), retryPlayerConnection: vi.fn(), clearHandshakeTimer: vi.fn(),
  };
  const peerDestroy = vi.fn();
  const connection = { close: vi.fn() };
  const runtime = { peer: { id: 'peer-1', destroy: peerDestroy } };
  const context = {
    ...calls,
    playerRef: { current: runtime }, teamChangeTimerRef: { current: null },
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

  it('shows the podium to a Player who rejoins from the last result once the Host is on it', () => {
    const earlier = { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [] }, uiPhase: 'ROUND_RESULT' } as unknown as PlayerRoomSnapshot;
    const existingSession = { roomId: 'room-1', token: 'tok', playerSnapshot: earlier } as SavedPlayerSession;
    const { context, calls } = setup({ existingSession });
    send(context, { type: 'JOIN_ACK', success: true, playerSnapshot: snapshotFor('FINAL_PODIUM') });
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ phase: 'FINAL_PODIUM' }));
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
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
  it('shows the round result as the Host sends it, also when it changes while it is on screen', () => {
    const { context, calls } = setup();
    const summary = snapshotFor('ROUND_SUMMARY');
    send(context, { type: 'STATE', snapshot: summary });
    expect(calls.setScreen).toHaveBeenLastCalledWith('playerResult');
    send(context, { type: 'STATE', snapshot: { ...summary, nominate: { choices: [], chosenId: 'p2' } } });
    expect(calls.setSnapshot).toHaveBeenLastCalledWith(expect.objectContaining({ nominate: { choices: [], chosenId: 'p2' } }));
  });
  it('does not send a Player back from the podium when the last result is sent again', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', finalPodiumSnapshot: snapshotFor('FINAL_PODIUM') } as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'STATE', snapshot: { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [], mvp: null } } });
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
    expect(storage.persistPlayerSnapshot).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'FINAL_PODIUM' }), true);
  });
  it('follows the Host to the podium also after a reload on the last result', () => {
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', playerSnapshot: { ...snapshotFor('ROUND_SUMMARY'), finalPodium: { finalStandings: [], teamStandings: [] } } } as unknown as SavedPlayerSession);
    const { context, calls } = setup();
    send(context, { type: 'STATE', snapshot: snapshotFor('FINAL_PODIUM') });
    expect(calls.setScreen).toHaveBeenCalledWith('playerPodium');
    expect(calls.setSnapshot).toHaveBeenCalledWith(expect.objectContaining({ phase: 'FINAL_PODIUM' }));
  });
});

describe('an answer on its way to the Host', () => {
  afterEach(() => clearUnconfirmedAnswer());
  const tapped = () => rememberUnconfirmedAnswer({ playerId: 'p1', questionIndex: 0, option: 2 });

  it('stays selected when a state that left the Host before it arrives', () => {
    const { context, calls } = setup();
    tapped();
    send(context, { type: 'STATE', snapshot: snapshotFor('QUESTION_ACTIVE') });
    expect(calls.setSelectedOption).toHaveBeenLastCalledWith(2);
  });

  it('gives way to what the Host says once it has it, or refused it as too late', () => {
    const { context, calls } = setup();
    tapped();
    vi.mocked(storage.readSavedPlayer).mockReturnValue({ roomId: 'room-1', token: 'tok', playerSnapshot: snapshotFor('QUESTION_ACTIVE') });
    send(context, { type: 'ANSWER_REJECTED', questionIndex: 0, reason: 'TOO_LATE' });
    send(context, { type: 'STATE', snapshot: snapshotFor('QUESTION_ACTIVE') });
    expect(calls.setSelectedOption).toHaveBeenLastCalledWith(null);

    tapped();
    const confirmed = snapshotFor('QUESTION_ACTIVE');
    send(context, { type: 'STATE', snapshot: { ...confirmed, self: { ...confirmed.self, lastAnswer: 2 } } });
    send(context, { type: 'STATE', snapshot: { ...confirmed, self: { ...confirmed.self, lastAnswer: 1 } } });
    expect(calls.setSelectedOption).toHaveBeenLastCalledWith(1);
  });
});

describe('teams', () => {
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
  it('answers a ping and takes the Host clock from it', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { context } = setup();
    send(context, { type: 'PING', timestamp: 1400 });
    expect(context.clockOffsetRef.current).toBe(400);
    expect(transport.sendSecure).toHaveBeenCalledWith(context.connection, { type: 'PONG', timestamp: 1400 }, null, 'peer-1');
  });
  it('reads the Host clock from a state before showing it, so no countdown starts off a wrong clock', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { context, calls } = setup();
    calls.setSnapshot.mockImplementation(() => expect(context.clockOffsetRef.current).toBe(60_000));
    send(context, { type: 'STATE', snapshot: snapshotFor('QUESTION_ACTIVE'), sentAt: 61_000 });
    expect(calls.setSnapshot).toHaveBeenCalledOnce();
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
