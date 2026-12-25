import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import type { RoomConnection } from '../net/p2p';
import * as transport from '../net/transport';
import type { HostRuntime } from '../app/types';
import { connectionTabs } from './hostJoin';
import { createJoinFlow } from './hostJoinFlow';
import type { HostSync } from './hostSync';

const ada: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const base: RoomSnapshot = {
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
};

/** A connection that records the handlers registered with `on` so a test can fire `close`. */
function fakeConnection() {
  const handlers = new Map<string, () => void>();
  return {
    open: true,
    close: vi.fn(),
    on: vi.fn((event: string, handler: () => void) => { handlers.set(event, handler); }),
    fire: (event: string) => handlers.get(event)?.(),
  };
}
type FakeConnection = ReturnType<typeof fakeConnection>;
const asConnection = (connection: FakeConnection) => connection as unknown as RoomConnection;

function setup(snapshot: RoomSnapshot = base) {
  const sent: Array<{ type: string } & Record<string, unknown>> = [];
  vi.spyOn(transport, 'sendSecure').mockImplementation((_connection, message) => {
    sent.push(message as never);
    return Promise.resolve();
  });
  const lastSent = new Map<string, string>();
  const runtime = {
    snapshot, key: null, peer: { id: 'host' }, connections: new Map(), pendingJoins: new Map(), lastPong: new Map(),
    teamWatchers: new Map(),
  } as unknown as HostRuntime;
  const saveSnapshot = vi.fn((target: HostRuntime, next: RoomSnapshot) => { target.snapshot = next; });
  const updatePlayerConnections = vi.fn((target: HostRuntime, players: Player[]) => { target.snapshot = { ...target.snapshot, players }; });
  const flow = createJoinFlow({ runtime, saveSnapshot, updatePlayerConnections, syncOf: () => ({ lastSent }) as unknown as HostSync });
  return { runtime, flow, sent, saveSnapshot, updatePlayerConnections, lastSent };
}

afterEach(() => vi.restoreAllMocks());

describe('createJoinFlow', () => {
  it('admits a Player: registers the connection, saves the roster and acknowledges the join', () => {
    const { runtime, flow, sent, saveSnapshot, lastSent } = setup();
    const connection = fakeConnection();
    flow.completeJoin(asConnection(connection), ada, false);
    expect(runtime.connections.get('p1')).toBe(connection);
    expect(runtime.lastPong.has('p1')).toBe(true);
    expect(saveSnapshot).toHaveBeenCalledWith(runtime, expect.objectContaining({ players: [ada] }), true);
    expect(sent[0]).toMatchObject({ type: 'JOIN_ACK', success: true, sessionToken: 't1', roomConfig: { gameMode: 'SOLO' } });
    // The Host's clock follows at once, not with the next heartbeat.
    expect(sent[1]).toMatchObject({ type: 'PING', timestamp: expect.any(Number) });
    expect(lastSent.has('p1')).toBe(true);
  });

  it('marks the Player disconnected when their connection closes, but not when it was replaced', () => {
    const { runtime, flow, updatePlayerConnections } = setup();
    const first = fakeConnection();
    flow.completeJoin(asConnection(first), ada, false);
    const second = fakeConnection();
    flow.completeJoin(asConnection(second), ada, true);
    expect(first.close).toHaveBeenCalled();
    first.fire('close');
    expect(updatePlayerConnections).not.toHaveBeenCalled();
    second.fire('close');
    expect(updatePlayerConnections).toHaveBeenCalledTimes(1);
    expect(runtime.connections.has('p1')).toBe(false);
    expect(runtime.snapshot.players[0].connected).toBe(false);
  });

  it('tells a second tab\'s predecessor that it was replaced before closing it, and stays silent for the same tab', async () => {
    const { flow, sent } = setup();
    const [first, again, other] = [fakeConnection(), fakeConnection(), fakeConnection()];
    connectionTabs.set(first, 'tab-1');
    connectionTabs.set(again, 'tab-1');
    connectionTabs.set(other, 'tab-2');
    flow.completeJoin(asConnection(first), ada, false);
    flow.completeJoin(asConnection(again), ada, true);
    expect(sent.map((message) => message.type)).not.toContain('SESSION_REPLACED');
    expect(first.close).toHaveBeenCalled();
    flow.completeJoin(asConnection(other), ada, true);
    expect(sent.map((message) => message.type)).toContain('SESSION_REPLACED');
    await vi.waitFor(() => expect(again.close).toHaveBeenCalled());
  });

  it('queues a Player for approval and removes the entry when they leave first', () => {
    const { runtime, flow, sent } = setup();
    const connection = fakeConnection();
    flow.queueJoin(asConnection(connection), { type: 'JOIN', nickname: 'Ada' }, { ...ada, id: 'w1' });
    expect(runtime.pendingJoins.has('w1')).toBe(true);
    expect(runtime.snapshot.pendingJoins).toEqual([{ id: 'w1', nickname: 'Ada' }]);
    expect(sent[0]).toMatchObject({ type: 'JOIN_PENDING' });
    connection.fire('close');
    expect(runtime.pendingJoins.has('w1')).toBe(false);
    expect(runtime.snapshot.pendingJoins).toEqual([]);
  });

  it('approves a queued Player: they enter the roster and the request leaves the queue', () => {
    const { runtime, flow, sent } = setup();
    const connection = fakeConnection();
    flow.queueJoin(asConnection(connection), { type: 'JOIN', nickname: 'Bea' }, { ...ada, id: 'w1', nickname: 'Bea' });
    runtime.approveJoin?.('w1');
    expect(runtime.pendingJoins.size).toBe(0);
    expect(runtime.snapshot.pendingJoins).toEqual([]);
    expect(runtime.snapshot.players.map((person) => person.nickname)).toEqual(['Bea']);
    expect(sent.some((message) => message.type === 'JOIN_ACK' && message.success === true)).toBe(true);
  });

  it('ignores an approval or a rejection for somebody who is not waiting', () => {
    const { runtime, flow, sent } = setup();
    expect(flow).toBeDefined();
    runtime.approveJoin?.('nobody');
    runtime.rejectJoin?.('nobody');
    expect(sent).toHaveLength(0);
  });

  it('rejects a queued Player: they hear the refusal and the connection closes after it', async () => {
    const { runtime, flow, sent } = setup();
    const connection = fakeConnection();
    flow.queueJoin(asConnection(connection), { type: 'JOIN', nickname: 'Bea' }, { ...ada, id: 'w1' });
    runtime.rejectJoin?.('w1');
    expect(runtime.pendingJoins.size).toBe(0);
    expect(sent[sent.length - 1]).toMatchObject({ type: 'JOIN_ACK', success: false, errorCode: 'JOIN_REJECTED' });
    await Promise.resolve();
    await Promise.resolve();
    expect(connection.close).toHaveBeenCalled();
  });

  it('refuses an approved Player the Room can no longer take, without losing the queue', () => {
    const { runtime, flow, sent } = setup({ ...base, players: [{ ...ada, id: 'x', token: 'tx' }] });
    const connection = fakeConnection();
    flow.queueJoin(asConnection(connection), { type: 'JOIN', nickname: 'Ada' }, { ...ada, id: 'w1' });
    runtime.approveJoin?.('w1');
    const failure = sent.find((message) => message.type === 'JOIN_ACK' && message.success === false);
    expect(failure).toBeDefined();
    expect(runtime.snapshot.pendingJoins).toEqual([]);
  });

  it('lets a phone that asks again replace its own waiting request, and nobody else\'s', () => {
    const { runtime, flow } = setup();
    const [old, other] = [fakeConnection(), fakeConnection()];
    flow.queueJoin(asConnection(old), { type: 'JOIN', nickname: 'Ada', device: 'phone-1' }, { ...ada, id: 'w1' });
    flow.queueJoin(asConnection(other), { type: 'JOIN', nickname: 'Bea', device: 'phone-1' }, { ...ada, id: 'w2', nickname: 'Bea' });
    flow.replaceRequest(asConnection(fakeConnection()), { type: 'JOIN', nickname: 'Ada', device: 'phone-1' });
    expect([...runtime.pendingJoins.keys()]).toEqual(['w2']);
    expect(runtime.snapshot.pendingJoins?.map((person) => person.id)).toEqual(['w2']);
    expect(old.close).toHaveBeenCalled();
    expect(other.close).not.toHaveBeenCalled();
  });

  it('tells an earlier tab that its request moved, but not a tab that only connects again', async () => {
    const { flow, sent } = setup();
    const [old, sameTab, otherTab] = [fakeConnection(), fakeConnection(), fakeConnection()];
    connectionTabs.set(old, 'tab-1');
    connectionTabs.set(sameTab, 'tab-1');
    connectionTabs.set(otherTab, 'tab-2');
    const request = { type: 'JOIN', nickname: 'Ada', device: 'phone-1' };
    flow.queueJoin(asConnection(old), request, { ...ada, id: 'w1' });
    flow.replaceRequest(asConnection(sameTab), request);
    expect(sent.map((message) => message.type)).not.toContain('SESSION_REPLACED');
    expect(old.close).toHaveBeenCalled();
    flow.queueJoin(asConnection(sameTab), request, { ...ada, id: 'w2' });
    flow.replaceRequest(asConnection(otherTab), request);
    expect(sent.map((message) => message.type)).toContain('SESSION_REPLACED');
    await vi.waitFor(() => expect(sameTab.close).toHaveBeenCalled());
  });

  it('keeps counts fresh for a Player who stays connected while choosing a team', () => {
    const teams = [{ id: 'a', name: 'Jade', color: '#0a0' }, { id: 'b', name: 'Plum', color: '#a0a' }];
    const { runtime, flow, sent } = setup({ ...base, teamMode: true, teams, teamAssignment: 'MANUAL' });
    const connection = fakeConnection();
    flow.sendJoinFailure(asConnection(connection), 'TEAM_FULL', 'That team is full.', false, true);
    expect(sent[0]).toMatchObject({ type: 'JOIN_ACK', success: false, retryable: true, roomConfig: { gameMode: 'TEAMS' } });
    expect(runtime.teamWatchers?.has(asConnection(connection))).toBe(true);
    connection.fire('close');
    expect(runtime.teamWatchers?.has(asConnection(connection))).toBe(false);
  });

  it('refuses the waiting requests once the Room closes to newcomers, and keeps them while it takes them', () => {
    const { runtime, flow, sent } = setup();
    const connection = fakeConnection();
    flow.queueJoin(asConnection(connection), { type: 'JOIN', nickname: 'Ada' }, ada);
    // Still in the lobby, and a started game that stays open.
    expect(runtime.turnAwayClosed(runtime.snapshot)).toBe(runtime.snapshot);
    const open: RoomSnapshot = { ...runtime.snapshot, phase: 'QUESTION_ACTIVE', options: { ...DEFAULT_ROOM_OPTIONS, lockJoinAfterStart: false } };
    expect(runtime.turnAwayClosed(open)).toBe(open);
    const locked = runtime.turnAwayClosed({ ...open, options: DEFAULT_ROOM_OPTIONS });
    expect(locked.pendingJoins).toEqual([]);
    expect(runtime.pendingJoins.size).toBe(0);
    expect(sent[sent.length - 1]).toMatchObject({ type: 'JOIN_ACK', success: false, errorCode: 'LOBBY_LOCKED' });
  });

});
