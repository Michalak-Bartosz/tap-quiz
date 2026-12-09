import { describe, expect, it, vi } from 'vitest';
import { demoQuiz, type Player, type RoomSnapshot } from '../domain';
import type { RoomConnection } from '../p2p';
import * as transport from '../transport';
import { handleHostMessage, type HostMessageContext } from './hostMessages';
import type { HostRuntime } from './types';

const player: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const snapshot: RoomSnapshot = {
  phase: 'LOBBY', quiz: demoQuiz, questionIndex: 0, players: [player], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
};

function setup(runtimeExtra: Partial<HostRuntime> = {}) {
  const runtime = { snapshot, connections: new Map(), pendingJoins: new Map(), lastPong: new Map(), rttSamples: new Map(), ...runtimeExtra } as unknown as HostRuntime;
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

describe('handleHostMessage answer grace', () => {
  const question = demoQuiz.questions[0];
  function active(endsAt: number, rtt: number[]) {
    const connection = {} as RoomConnection;
    const active: RoomSnapshot = { ...snapshot, phase: 'QUESTION_ACTIVE', endsAt, answers: {}, quiz: { ...demoQuiz, questions: [question] } };
    const { runtime, context } = setup({ snapshot: active, connections: new Map([['p1', connection]]), rttSamples: new Map([['p1', rtt]]), peer: { id: 'host' } as never });
    return { connection, runtime, context };
  }
  const submit = { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 0 } as never;
  it('records a late answer inside the measured grace, with time capped at the deadline', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_500);
    const { connection, context } = active(10_000, [800]);
    handleHostMessage(context, connection, submit);
    const saved = context.saveSnapshot.mock.calls[0][1] as RoomSnapshot;
    expect(saved.answers?.t1.timestamp).toBe(10_000);
    vi.useRealTimers();
  });
  it('does not record an answer past the grace', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_500);
    const { connection, context } = active(10_000, [100]);
    const send = vi.spyOn(transport, 'sendSecure').mockResolvedValue(undefined as never);
    handleHostMessage(context, connection, submit);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(connection, { type: 'ANSWER_REJECTED', questionIndex: 0, reason: 'TOO_LATE' }, null, 'host');
    send.mockRestore();
    vi.useRealTimers();
  });
  it('measures RTT from the echoed PONG timestamp', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    const { runtime, connection, context } = active(10_000, []);
    handleHostMessage(context, connection, { type: 'PONG', timestamp: 4_600 } as never);
    expect(runtime.rttSamples.get('p1')).toEqual([400]);
    vi.useRealTimers();
  });
});
