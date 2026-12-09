import { describe, expect, it, vi } from 'vitest';
import { demoQuiz, type Player, type RoomSnapshot } from '../domain';
import type { RoomConnection } from '../p2p';
import { handleHostMessage, type HostMessageContext } from './hostMessages';
import type { HostRuntime } from './types';

const player: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const snapshot: RoomSnapshot = {
  phase: 'LOBBY', quiz: demoQuiz, questionIndex: 0, players: [player], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
};

function setup(runtimeExtra: Partial<HostRuntime> = {}) {
  const runtime = { snapshot, connections: new Map(), pendingJoins: new Map(), lastPong: new Map(), ...runtimeExtra } as unknown as HostRuntime;
  const context = {
    runtime, key: null, saveSnapshot: vi.fn(), updatePlayerConnections: vi.fn(),
    sendJoinFailure: vi.fn(), queueJoin: vi.fn(), completeJoin: vi.fn(),
  } satisfies HostMessageContext;
  return { runtime, context };
}

describe('handleHostMessage join handling', () => {
  it('admits the first JOIN on a connection', () => {
    const { context } = setup();
    handleHostMessage(context, {} as RoomConnection, { type: 'JOIN', nickname: 'Bea' } as never);
    expect(context.completeJoin).toHaveBeenCalledTimes(1);
  });
  it('ignores a repeated JOIN or RECONNECT on a connection that already belongs to a Player', () => {
    const connection = {} as RoomConnection;
    const { context } = setup({ connections: new Map([['p1', connection]]) });
    handleHostMessage(context, connection, { type: 'JOIN', nickname: 'Bea' } as never);
    handleHostMessage(context, connection, { type: 'RECONNECT', sessionToken: 't1' } as never);
    expect(context.completeJoin).not.toHaveBeenCalled();
    expect(context.sendJoinFailure).not.toHaveBeenCalled();
  });
  it('ignores a repeated JOIN while the first is waiting for approval', () => {
    const connection = {} as RoomConnection;
    const { context } = setup({ pendingJoins: new Map([['x', { connection, message: { type: 'JOIN' } as never }]]) });
    handleHostMessage(context, connection, { type: 'JOIN', nickname: 'Bea' } as never);
    expect(context.queueJoin).not.toHaveBeenCalled();
    expect(context.completeJoin).not.toHaveBeenCalled();
  });
  it('admits a JOIN resubmitted by a connection the Host already approved without asking again', () => {
    const connection = {} as RoomConnection;
    const { runtime, context } = setup({ approvedJoins: new WeakSet([connection]) });
    runtime.snapshot = { ...snapshot, options: { manualApproval: true } as never };
    handleHostMessage(context, connection, { type: 'JOIN', nickname: 'Bea' } as never);
    expect(context.queueJoin).not.toHaveBeenCalled();
    expect(context.completeJoin).toHaveBeenCalledTimes(1);
    expect(runtime.approvedJoins?.has(connection)).toBe(false);
  });
  it('still queues a first JOIN for approval', () => {
    const { runtime, context } = setup({ approvedJoins: new WeakSet() });
    runtime.snapshot = { ...snapshot, options: { manualApproval: true } as never };
    handleHostMessage(context, {} as RoomConnection, { type: 'JOIN', nickname: 'Bea' } as never);
    expect(context.queueJoin).toHaveBeenCalledTimes(1);
  });
});
