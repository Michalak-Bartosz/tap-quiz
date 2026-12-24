import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type RoomSnapshot } from '../domain';
import type { RoomConnection } from '../net/p2p';
import * as transport from '../net/transport';
import { handleHostMessage, type HostMessageContext } from './hostMessages';
import type { HostRuntime } from '../app/types';

const player: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
const snapshot: RoomSnapshot = {
  phase: 'LOBBY', quiz: DEFAULT_DEMO_QUIZ, questionIndex: 0, players: [player], teams: [], teamMode: false,
  teamAssignment: 'AUTO', scoringMode: 'DYNAMIC', roundAnswers: 0,
};

function setup(runtimeExtra: Partial<HostRuntime> = {}) {
  const runtime = { snapshot, connections: new Map(), pendingJoins: new Map(), lastPong: new Map(), rttSamples: new Map(), judgeToken: 'secret', judges: new Set(), ...runtimeExtra } as unknown as HostRuntime;
  const context = {
    runtime, key: null, saveSnapshot: vi.fn(), dropPlayer: vi.fn(), updatePlayerConnections: vi.fn(),
    sendJoinFailure: vi.fn(), queueJoin: vi.fn(), replaceRequest: vi.fn(), completeJoin: vi.fn(), scheduleBuzzSettle: vi.fn(), judgeBuzz: vi.fn(), answerAloud: vi.fn(), correctVerdict: vi.fn(),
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
  it('still queues a first JOIN for approval', () => {
    const { runtime, context } = setup();
    runtime.snapshot = { ...snapshot, options: { manualApproval: true } as never };
    handleHostMessage(context, {} as RoomConnection, { type: 'JOIN', nickname: 'Bea' } as never);
    expect(context.queueJoin).toHaveBeenCalledTimes(1);
  });
});

describe('handleHostMessage language', () => {
  it('takes a language the app knows and ignores anything else, which would leave the saved Room unreadable', () => {
    const connection = {} as RoomConnection;
    const { context } = setup({ connections: new Map([['p1', connection]]) });
    handleHostMessage(context, connection, { type: 'LANGUAGE', language: 'xx' } as never);
    handleHostMessage(context, connection, { type: 'LANGUAGE' } as never);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    handleHostMessage(context, connection, { type: 'LANGUAGE', language: 'pl' } as never);
    expect(context.saveSnapshot).toHaveBeenCalledTimes(1);
  });
});

describe('handleHostMessage answer grace', () => {
  const question = DEFAULT_DEMO_QUIZ.questions[0];
  function active(endsAt: number, rtt: number[]) {
    const connection = {} as RoomConnection;
    const active: RoomSnapshot = { ...snapshot, phase: 'QUESTION_ACTIVE', endsAt, answers: {}, quiz: { ...DEFAULT_DEMO_QUIZ, questions: [question] } };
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

describe('handleHostMessage connection housekeeping', () => {
  const connection = {} as RoomConnection;
  const sendSecure = () => vi.spyOn(transport, 'sendSecure').mockResolvedValue(undefined as never);
  const teamRoom = (phase: RoomSnapshot['phase'], playerTeam?: string): RoomSnapshot => ({
    ...snapshot,
    phase,
    teamMode: true,
    teams: [{ id: 't1', name: 'Jade', color: '#111' }, { id: 't2', name: 'Coral', color: '#222' }],
    players: [{ ...player, teamId: playerTeam }],
  });
  const linked = (room: RoomSnapshot) => setup({ snapshot: room, connections: new Map([['p1', connection]]), peer: { id: 'host' } as never });

  it('ignores messages from a connection that has no Player', () => {
    const { context } = setup({ peer: { id: 'host' } as never });
    handleHostMessage(context, connection, { type: 'PONG', timestamp: 1 } as never);
    handleHostMessage(context, connection, { type: 'TEAM_CHANGE', teamId: 't1', sessionToken: 't1' } as never);
    handleHostMessage(context, connection, { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 0 } as never);
    handleHostMessage(context, connection, { type: 'LEAVE', sessionToken: 't1' } as never);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    expect(context.updatePlayerConnections).not.toHaveBeenCalled();
  });

  it('marks a Player who answers a ping as connected again', () => {
    const { context, runtime } = linked({ ...snapshot, players: [{ ...player, connected: false }] });
    handleHostMessage(context, connection, { type: 'PONG' } as never);
    expect(runtime.lastPong.has('p1')).toBe(true);
    expect(context.updatePlayerConnections).toHaveBeenCalledWith(runtime, [expect.objectContaining({ id: 'p1', connected: true })]);
  });

  it('does not touch Players that are already connected', () => {
    const { context } = linked(snapshot);
    handleHostMessage(context, connection, { type: 'PONG' } as never);
    expect(context.updatePlayerConnections).not.toHaveBeenCalled();
  });

  it('moves a Player to another team in the lobby and confirms', () => {
    const send = sendSecure();
    const { context, runtime } = linked(teamRoom('LOBBY', 't1'));
    handleHostMessage(context, connection, { type: 'TEAM_CHANGE', teamId: 't2', sessionToken: 't1' } as never);
    const saved = vi.mocked(context.saveSnapshot).mock.calls[0][1];
    expect(saved.players[0].teamId).toBe('t2');
    expect(send).toHaveBeenCalledWith(connection, { type: 'TEAM_CHANGE_ACK', success: true }, null, 'host');
    expect(runtime.snapshot.players[0].teamId).toBe('t1');
    send.mockRestore();
  });

  it('confirms without saving when the Player is already on that team', () => {
    const send = sendSecure();
    const { context } = linked(teamRoom('LOBBY', 't1'));
    handleHostMessage(context, connection, { type: 'TEAM_CHANGE', teamId: 't1', sessionToken: 't1' } as never);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(connection, { type: 'TEAM_CHANGE_ACK', success: true }, null, 'host');
    send.mockRestore();
  });

  it('refuses a team change once the game started', () => {
    const send = sendSecure();
    const { context } = linked(teamRoom('QUESTION_ACTIVE', 't1'));
    handleHostMessage(context, connection, { type: 'TEAM_CHANGE', teamId: 't2', sessionToken: 't1' } as never);
    expect(send).toHaveBeenCalledWith(connection, { type: 'TEAM_CHANGE_ACK', success: false, errorCode: 'LOBBY_LOCKED' }, null, 'host');
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    send.mockRestore();
  });

  it('refuses a team change with a wrong token, an unknown team, or outside team mode', () => {
    const send = sendSecure();
    for (const [room, message] of [
      [teamRoom('LOBBY', 't1'), { teamId: 't2', sessionToken: 'other' }],
      [teamRoom('LOBBY', 't1'), { teamId: 'nope', sessionToken: 't1' }],
      [{ ...teamRoom('LOBBY', 't1'), teamMode: false }, { teamId: 't2', sessionToken: 't1' }],
    ] as const) {
      send.mockClear();
      const { context } = linked(room);
      handleHostMessage(context, connection, { type: 'TEAM_CHANGE', ...message } as never);
      expect(send).toHaveBeenCalledWith(connection, { type: 'TEAM_CHANGE_ACK', success: false, errorCode: 'INVALID_TEAM' }, null, 'host');
      expect(context.saveSnapshot).not.toHaveBeenCalled();
    }
    send.mockRestore();
  });

  it('removes a Player who leaves with the right token and closes the connection', () => {
    const close = vi.fn();
    const own = { close } as unknown as RoomConnection;
    const { context, runtime } = setup({ connections: new Map([['p1', own]]), lastPong: new Map([['p1', 1]]) });
    handleHostMessage(context, own, { type: 'LEAVE', sessionToken: 't1' } as never);
    expect(runtime.connections.size).toBe(0);
    expect(runtime.lastPong.size).toBe(0);
    expect(context.dropPlayer).toHaveBeenCalledWith(runtime, expect.objectContaining({ players: [] }), 'p1', true);
    expect(close).toHaveBeenCalled();
  });

  it('ignores a LEAVE with a wrong token', () => {
    const close = vi.fn();
    const own = { close } as unknown as RoomConnection;
    const { context, runtime } = setup({ connections: new Map([['p1', own]]) });
    handleHostMessage(context, own, { type: 'LEAVE', sessionToken: 'wrong' } as never);
    expect(runtime.connections.size).toBe(1);
    expect(close).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage answer submissions', () => {
  const connection = {} as RoomConnection;
  const choice = DEFAULT_DEMO_QUIZ.questions[0];
  const textQuestion = { id: 'qt', kind: 'TEXT', text: 'Capital?', options: [], correctOptionIndex: 0, acceptedAnswers: ['Warsaw'], timeLimit: 20, pointsWeight: 1 } as never;
  function room(extra: Partial<RoomSnapshot> = {}, question = choice) {
    const active: RoomSnapshot = {
      ...snapshot, phase: 'QUESTION_ACTIVE', endsAt: Date.now() + 60_000, answers: {}, quiz: { ...DEFAULT_DEMO_QUIZ, questions: [question] }, ...extra,
    };
    return setup({ snapshot: active, connections: new Map([['p1', connection]]), peer: { id: 'host' } as never });
  }
  const submit = (extra: Record<string, unknown> = {}) => ({ type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 1, ...extra }) as never;

  it('saves a valid answer with deferred persistence', () => {
    const { context } = room();
    handleHostMessage(context, connection, submit());
    expect(context.saveSnapshot).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ answers: { t1: expect.objectContaining({ selectedOption: 1 }) } }), true);
  });

  it('ignores answers for a stale question or with an invalid option', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { context } = room();
    handleHostMessage(context, connection, submit({ questionIndex: 7 }));
    handleHostMessage(context, connection, submit({ selectedOption: 99 }));
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('tells the phone a tap after the deadline was too late', () => {
    const send = vi.spyOn(transport, 'sendSecure').mockResolvedValue(undefined as never);
    const { context } = room({ endsAt: Date.now() - 60_000 });
    handleHostMessage(context, connection, submit());
    expect(send).toHaveBeenCalledWith(connection, { type: 'ANSWER_REJECTED', questionIndex: 0, reason: 'TOO_LATE' }, null, 'host');
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    send.mockRestore();
  });

  it('keeps the first answer when the Host locks answers', () => {
    const { context } = room({ options: { lockAnswerAfterFirstChoice: true } as never, answers: { t1: { selectedOption: 0, answeredAt: 1 } } as never });
    handleHostMessage(context, connection, submit());
    expect(context.saveSnapshot).not.toHaveBeenCalled();
  });

  it('ignores a repeat of the same answer but accepts a changed one', () => {
    const { context } = room({ answers: { t1: { selectedOption: 1, answeredAt: 1 } } as never });
    handleHostMessage(context, connection, submit());
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    handleHostMessage(context, connection, submit({ selectedOption: 2 }));
    expect(context.saveSnapshot).toHaveBeenCalledTimes(1);
  });

  it('trims typed answers and rejects empty or oversized ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { context } = room({}, textQuestion);
    handleHostMessage(context, connection, submit({ selectedOption: 0, text: '   ' }));
    handleHostMessage(context, connection, submit({ selectedOption: 0, text: 'x'.repeat(500) }));
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    handleHostMessage(context, connection, submit({ selectedOption: 0, text: '  Warsaw ' }));
    expect(vi.mocked(context.saveSnapshot).mock.calls[0][1].answers?.t1).toMatchObject({ text: 'Warsaw' });
    warn.mockRestore();
  });

  it('ignores a non-numeric option', () => {
    const { context } = room();
    handleHostMessage(context, connection, submit({ selectedOption: 'a' }));
    expect(context.saveSnapshot).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage buzzer claims', () => {
  const ann: Player = { id: 'p1', token: 't1', nickname: 'Ada', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 };
  const bob: Player = { ...ann, id: 'p2', token: 't2', nickname: 'Bo' };
  const oral = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'o', kind: 'ORAL' as const, options: [], correctOptionIndex: 0, delivery: 'buzzer' as const };
  const open = (): RoomSnapshot => ({
    ...snapshot, phase: 'QUESTION_ACTIVE', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [oral] }, players: [ann, bob], startTime: Date.now(), endsAt: Date.now() + 20_000,
    buzz: { attempt: 0, step: 'ARMED', armedAt: Date.now(), blocked: [], attempts: [] },
  });
  const link = (runtime: HostRuntime, connection: RoomConnection, id: string) => runtime.connections.set(id, connection);
  const claim = (extra: Record<string, unknown> = {}) => ({ type: 'BUZZ_CLAIM', questionIndex: 0, attempt: 0, ...extra }) as never;

  it('collects a valid claim and asks for it to be settled', () => {
    const connection = {} as RoomConnection;
    const { runtime, context } = setup({ snapshot: open() });
    link(runtime, connection, 'p1');
    handleHostMessage(context, connection, claim());
    expect(runtime.buzzRound?.claims.map((entry) => entry.playerId)).toEqual(['p1']);
    expect(context.scheduleBuzzSettle).toHaveBeenCalledTimes(1);
  });

  it('keeps the earlier claims of an attempt when more arrive, and ignores a repeat from the same Player', () => {
    const first = {} as RoomConnection;
    const second = {} as RoomConnection;
    const { runtime, context } = setup({ snapshot: open() });
    link(runtime, first, 'p1');
    link(runtime, second, 'p2');
    handleHostMessage(context, first, claim());
    handleHostMessage(context, second, claim());
    handleHostMessage(context, first, claim());
    expect(runtime.buzzRound?.claims.map((entry) => entry.playerId)).toEqual(['p1', 'p2']);
  });

  it('ignores claims for a stale attempt or question, from a shut-out Player, or on a question that is not a buzzer', () => {
    const connection = {} as RoomConnection;
    const room = open();
    const { runtime, context } = setup({ snapshot: { ...room, buzz: { ...room.buzz!, attempt: 2, blocked: ['p1'] } } });
    link(runtime, connection, 'p1');
    handleHostMessage(context, connection, claim({ attempt: 1 }));
    handleHostMessage(context, connection, claim({ attempt: 2, questionIndex: 3 }));
    handleHostMessage(context, connection, claim({ attempt: 2 }));
    const plain = setup({ snapshot: { ...open(), buzz: undefined } });
    link(plain.runtime, connection, 'p1');
    handleHostMessage(plain.context, connection, claim());
    expect(runtime.buzzRound).toBeUndefined();
    expect(plain.runtime.buzzRound).toBeUndefined();
    expect(context.scheduleBuzzSettle).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage judge', () => {
  const held = (attempt = 0): RoomSnapshot => ({
    ...snapshot, phase: 'QUESTION_ACTIVE', questionIndex: 0,
    buzz: { attempt, step: 'HELD', armedAt: 0, holder: 'p1', blocked: [], attempts: [] },
  });
  it('refuses a wrong judge token and gives no view', () => {
    const { context, runtime } = setup();
    handleHostMessage(context, {} as RoomConnection, { type: 'JUDGE_JOIN', judgeToken: 'guess' } as never);
    expect(context.sendJoinFailure).toHaveBeenCalledWith(expect.anything(), 'INVALID_JUDGE', expect.any(String), true);
    expect(runtime.judges.size).toBe(0);
  });
  it('accepts the judge token and then the verdict for the current attempt only', () => {
    const { context, runtime } = setup({ snapshot: held(1), peer: { id: 'host' } as never });
    const connection = { on: vi.fn(), open: true, send: vi.fn() } as unknown as RoomConnection;
    vi.spyOn(transport, 'sendSecure').mockResolvedValue(undefined as never);
    handleHostMessage(context, connection, { type: 'JUDGE_JOIN', judgeToken: 'secret' } as never);
    expect(runtime.judges.has(connection)).toBe(true);
    handleHostMessage(context, connection, { type: 'JUDGE_VERDICT', questionIndex: 0, attempt: 0, verdict: 'correct' } as never);
    expect(context.judgeBuzz).not.toHaveBeenCalled();
    handleHostMessage(context, connection, { type: 'JUDGE_VERDICT', questionIndex: 0, attempt: 1, verdict: 'wrong' } as never);
    expect(context.judgeBuzz).toHaveBeenCalledWith('wrong');
  });
  it('ignores a verdict from a connection that never joined as judge', () => {
    const { context } = setup({ snapshot: held() });
    handleHostMessage(context, {} as RoomConnection, { type: 'JUDGE_VERDICT', questionIndex: 0, attempt: 0, verdict: 'correct' } as never);
    expect(context.judgeBuzz).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage auto-judged buzzer answers', () => {
  const choice = { ...DEFAULT_DEMO_QUIZ.questions[0], id: 'c', kind: 'CHOICE' as const, options: ['A', 'B', 'C'], correctOptionIndex: 1, delivery: 'buzzer' as const };
  const held = (holder = 'p1'): RoomSnapshot => ({
    ...snapshot, phase: 'QUESTION_ACTIVE', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [choice] }, questionIndex: 0,
    buzz: { attempt: 0, step: 'HELD', armedAt: 0, holder, blocked: [], attempts: [] },
  });
  const connectionOf = (runtime: HostRuntime) => { const connection = {} as RoomConnection; runtime.connections.set('p1', connection); return connection; };
  it('judges the holder\'s tile at once', () => {
    const { context, runtime } = setup({ snapshot: held() });
    handleHostMessage(context, connectionOf(runtime), { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 1 } as never);
    expect(context.judgeBuzz).toHaveBeenCalledWith('correct', { option: 1 });
    handleHostMessage(context, connectionOf(runtime), { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 2 } as never);
    expect(context.judgeBuzz).toHaveBeenLastCalledWith('wrong', { option: 2 });
  });
  it('ignores answers from anybody but the holder, and tiles that do not exist', () => {
    const { context, runtime } = setup({ snapshot: held('someone-else') });
    handleHostMessage(context, connectionOf(runtime), { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 1 } as never);
    const mine = setup({ snapshot: held() });
    handleHostMessage(mine.context, connectionOf(mine.runtime), { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 9 } as never);
    expect(context.judgeBuzz).not.toHaveBeenCalled();
    expect(mine.context.judgeBuzz).not.toHaveBeenCalled();
    expect(mine.context.saveSnapshot).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage single delivery', () => {
  it('ignores an answer from a Player who is not the target', () => {
    const open: RoomSnapshot = { ...snapshot, phase: 'QUESTION_ACTIVE', startTime: 0, answerWindowStartTime: 0, endsAt: Date.now() + 10_000, target: 'someone-else' } as RoomSnapshot;
    const { context, runtime } = setup({ snapshot: open });
    const connection = {} as RoomConnection;
    runtime.connections.set('p1', connection);
    handleHostMessage(context, connection, { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 0 } as never);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
  });
});

describe('handleHostMessage reactions', () => {
  const lobby = () => {
    const connection = {} as RoomConnection;
    const { context, runtime } = setup({ connections: new Map([['p1', connection]]) });
    const showReaction = vi.fn();
    return { connection, runtime, context: { ...context, showReaction } as HostMessageContext, showReaction };
  };
  it('shows a reaction from a connected Player in the lobby', () => {
    const { connection, context, showReaction } = lobby();
    handleHostMessage(context, connection, { type: 'REACT', emoji: '🔥' } as never);
    expect(showReaction).toHaveBeenCalledWith('p1', '🔥');
  });
  it('ignores an unknown emoji, a connection without a Player, and a Room that does not take reactions', () => {
    const { connection, runtime, context, showReaction } = lobby();
    handleHostMessage(context, connection, { type: 'REACT', emoji: '💥' } as never);
    handleHostMessage(context, {} as RoomConnection, { type: 'REACT', emoji: '🔥' } as never);
    runtime.snapshot = { ...snapshot, phase: 'QUESTION_ACTIVE' };
    handleHostMessage(context, connection, { type: 'REACT', emoji: '🔥' } as never);
    expect(showReaction).not.toHaveBeenCalled();
  });
  it('lets one Player react only once per cooldown', () => {
    const { connection, context, showReaction } = lobby();
    handleHostMessage(context, connection, { type: 'REACT', emoji: '🔥' } as never);
    handleHostMessage(context, connection, { type: 'REACT', emoji: '🎉' } as never);
    expect(showReaction).toHaveBeenCalledTimes(1);
  });
});

describe('handleHostMessage nomination', () => {
  const quiz = {
    ...DEFAULT_DEMO_QUIZ,
    questions: DEFAULT_DEMO_QUIZ.questions.slice(0, 2).map((question) => ({ ...question, delivery: 'single' as const })),
  };
  const winner: Player = { ...player, lastCorrect: true };
  const other: Player = { ...player, id: 'p2', token: 't2', nickname: 'Bea' };
  const summary = (extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
    ...snapshot, phase: 'ROUND_SUMMARY', quiz, questionIndex: 0, players: [winner, other], target: 'p1', options: { nominate: true } as never, ...extra,
  });
  const connect = (open: RoomSnapshot) => {
    const connection = {} as RoomConnection;
    const { context, runtime } = setup({ snapshot: open, connections: new Map([['p1', connection]]) });
    return { connection, context, runtime };
  };
  it('lets the Player who answered correctly choose who is asked next', () => {
    const { connection, context, runtime } = connect(summary());
    handleHostMessage(context, connection, { type: 'NOMINATE', questionIndex: 0, targetId: 'p2' } as never);
    expect(context.saveSnapshot).toHaveBeenCalledWith(runtime, expect.objectContaining({ nextTarget: 'p2' }), true);
  });
  it('ignores a choice for the wrong question, an unknown Player, a non-string target or somebody who may not choose', () => {
    const { connection, context } = connect(summary());
    handleHostMessage(context, connection, { type: 'NOMINATE', questionIndex: 3, targetId: 'p2' } as never);
    handleHostMessage(context, connection, { type: 'NOMINATE', questionIndex: 0, targetId: 'ghost' } as never);
    handleHostMessage(context, connection, { type: 'NOMINATE', questionIndex: 0, targetId: 7 } as never);
    const refused = connect(summary({ target: 'p2' }));
    handleHostMessage(refused.context, refused.connection, { type: 'NOMINATE', questionIndex: 0, targetId: 'p2' } as never);
    expect(context.saveSnapshot).not.toHaveBeenCalled();
    expect(refused.context.saveSnapshot).not.toHaveBeenCalled();
  });
});
