import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import type { RoomConnection } from '../net/p2p';
import * as transport from '../net/transport';
import { announceRoomEnded, broadcastPlayerStates, pushJudgeState, sendAudioClipEnded, sendQuestionStart } from './hostBroadcast';
import type { HostSync } from './hostSync';
import type { HostRuntime } from '../app/types';

const player: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const snapshot: RoomSnapshot = {
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [player], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
};
const connection = { open: true } as RoomConnection;

function setup(extra: Partial<HostRuntime> = {}) {
  const sent: Array<{ type: string } & Record<string, unknown>> = [];
  vi.spyOn(transport, 'sendSecure').mockImplementation((_connection, message) => {
    sent.push(message as never);
    return Promise.resolve();
  });
  const runtime = {
    snapshot, key: null, peer: { id: 'host' }, connections: new Map([['p1', connection]]), pendingJoins: new Map(),
    judges: new Set(), ...extra,
  } as unknown as HostRuntime;
  const sync = { lastSent: new Map() } as unknown as HostSync;
  return { runtime, sync, sent };
}

describe('hostBroadcast', () => {
  it('sends a Player their snapshot once, and again only when it changed', () => {
    const { runtime, sync, sent } = setup();
    broadcastPlayerStates(runtime, sync);
    broadcastPlayerStates(runtime, sync);
    expect(sent.filter((message) => message.type === 'STATE')).toHaveLength(1);
    runtime.snapshot = { ...snapshot, phase: 'ROUND_SUMMARY' };
    broadcastPlayerStates(runtime, sync);
    expect(sent.filter((message) => message.type === 'STATE')).toHaveLength(2);
  });
  it('skips Players that are not in the roster', () => {
    const { runtime, sync, sent } = setup({ connections: new Map([['ghost', connection]]) });
    broadcastPlayerStates(runtime, sync);
    expect(sent).toHaveLength(0);
  });
  it('sends the judge view only to open judge connections', () => {
    const { runtime, sent } = setup({ judges: new Set([connection, { open: false } as RoomConnection]) });
    pushJudgeState(runtime);
    expect(sent.map((message) => message.type)).toEqual(['JUDGE_STATE']);
  });
  it('announces the QUESTION_START of the opened question to every Player', () => {
    const { runtime, sent } = setup();
    sendQuestionStart(runtime, 0, 1234, false);
    expect(sent[0]).toMatchObject({ type: 'QUESTION_START', questionIndex: 0, startTime: 1234, timeLimit: DEFAULT_DEMO_QUIZ.questions[0].timeLimit });
    expect(sent[0]).not.toHaveProperty('audioClipDurationSec');
  });
  it('announces the end of an audio clip with the new deadline', () => {
    const { runtime, sent } = setup();
    sendAudioClipEnded(runtime, { ...snapshot, endsAt: 9000 });
    expect(sent[0]).toMatchObject({ type: 'AUDIO_CLIP_ENDED', endsAt: 9000 });
  });
  it('tells the judge that the room ended', async () => {
    const judge = { open: true } as RoomConnection;
    const { runtime, sent } = setup({ judges: new Set([judge]) });
    await announceRoomEnded(runtime);
    expect(sent.map((message) => message.type)).toEqual(['SESSION_ENDED', 'SESSION_ENDED']);
  });

  it('tells Players waiting for approval that the room ended', async () => {
    const waiting = { open: true } as RoomConnection;
    const { runtime, sent } = setup({ pendingJoins: new Map([['w', { connection: waiting, message: { type: 'JOIN' } }]]) });
    await announceRoomEnded(runtime);
    expect(sent.map((message) => message.type)).toEqual(['SESSION_ENDED', 'SESSION_ENDED']);
  });
});
