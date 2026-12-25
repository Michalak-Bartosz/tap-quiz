import type { RoomConnection } from '../net/p2p';
import { sendSecure } from '../net/transport';
import { toPlayerSnapshot } from '../game/roomSnapshots';
import type { PendingJoin, Player, RoomSnapshot } from '../domain';
import { withoutDepartedRecord } from '../round/departedLives';
import { admitPlayer, connectionTabs, joinsClosed, teamCountsOf, withJoinedPlayer } from './hostJoin';
import { sendReplaced } from './hostBroadcast';
import type { HostSync } from './hostSync';
import type { HostRuntime, WireMessage } from '../app/types';

type JoinFlowDeps = {
  runtime: HostRuntime;
  saveSnapshot: (runtime: HostRuntime, next: RoomSnapshot, deferred?: boolean) => void;
  updatePlayerConnections: (runtime: HostRuntime, players: Player[]) => void;
  syncOf: (runtime: HostRuntime) => HostSync;
};

/**
 * How a Player gets into the Room: the refusal, the approval queue and the admission itself. Installs
 * `approveJoin` / `rejectJoin` / `turnAwayClosed` on the runtime and returns the three steps the message handler needs.
 */
export function createJoinFlow({ runtime, saveSnapshot, updatePlayerConnections, syncOf }: JoinFlowDeps) {
  const { key } = runtime;
  const markDisconnected = (playerId: string) =>
    updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
      person.id === playerId ? { ...person, connected: false } : person));

  const sendJoinFailure = (
    connection: RoomConnection,
    errorCode: string,
    errorMessage: string,
    closeAfterSend = true,
    retryable = false,
  ) => {
    const response = sendSecure(connection, {
      type: 'JOIN_ACK',
      success: false,
      errorCode,
      errorMessage,
      ...(retryable ? { retryable: true } : {}),
      roomConfig: {
        gameMode: runtime.snapshot.teamMode ? 'TEAMS' : 'SOLO',
        teams: runtime.snapshot.teams,
        teamAssignment: runtime.snapshot.teamAssignment,
        teamCounts: teamCountsOf(runtime.snapshot),
      },
    }, key, runtime.peer.id);
    if (closeAfterSend) void response.finally(() => connection.close());
    else if (runtime.snapshot.teamMode && runtime.teamWatchers) {
      // The Player stays connected while choosing a team: keep the counts they see up to date.
      runtime.teamWatchers.set(connection, JSON.stringify(teamCountsOf(runtime.snapshot)));
      connection.on('close', () => runtime.teamWatchers?.delete(connection));
    }
  };

  /** Two tabs of one Player would take the seat, or the request for it, from each other: the older one is told to stop. */
  const closeSuperseded = (earlier: RoomConnection, connection: RoomConnection) => {
    const before = connectionTabs.get(earlier);
    const now = connectionTabs.get(connection);
    if (before && now && before !== now) void sendReplaced(runtime, earlier).finally(() => earlier.close());
    else earlier.close();
  };

  const completeJoin = (connection: RoomConnection, joined: Player, reconnect: boolean) => {
    const players = reconnect
      ? runtime.snapshot.players.map((person) => person.id === joined.id ? joined : person)
      : withJoinedPlayer(runtime.snapshot, joined);
    if (!reconnect) runtime.snapshot = withoutDepartedRecord(runtime.snapshot, joined);
    const previousConnection = runtime.connections.get(joined.id);
    runtime.teamWatchers?.delete(connection);
    runtime.connections.set(joined.id, connection);
    runtime.lastPong.set(joined.id, Date.now());
    connection.on('close', () => {
      if (runtime.connections.get(joined.id) !== connection) return;
      runtime.connections.delete(joined.id);
      runtime.lastPong.delete(joined.id);
      markDisconnected(joined.id);
    });
    if (previousConnection && previousConnection !== connection) closeSuperseded(previousConnection, connection);
    const next = { ...runtime.snapshot, players };
    const playerSnapshot = toPlayerSnapshot(next, joined.token);
    // Everyone else learns about the new Player through one coalesced broadcast instead of one STATE each.
    saveSnapshot(runtime, next, true);
    if (!playerSnapshot) return;
    syncOf(runtime).lastSent.set(joined.id, JSON.stringify(playerSnapshot));
    void sendSecure(connection, {
      type: 'JOIN_ACK',
      success: true,
      sessionToken: joined.token,
      roomConfig: {
        gameMode: next.teamMode ? 'TEAMS' : 'SOLO',
        teams: next.teams,
        teamAssignment: next.teamAssignment,
      },
      playerSnapshot,
      sentAt: Date.now(),
    }, key, runtime.peer.id);
    // Right away, not at the next heartbeat: the answer gives the first round trip, which late answers and buzzes need.
    void sendSecure(connection, { type: 'PING', timestamp: Date.now() }, key, runtime.peer.id);
  };

  const setPendingJoins = (pendingJoins: PendingJoin[]) => {
    saveSnapshot(runtime, { ...runtime.snapshot, pendingJoins });
  };

  /**
   * A phone that asks again while its earlier request still waits (its connection died without the Host noticing) takes the
   * old request's place, or its own name would be refused as already taken. When that earlier request is another tab's and
   * still alive, the tab is told to stop: it would otherwise connect again and take the place back.
   */
  const replaceRequest = (connection: RoomConnection, message: WireMessage) => {
    const { device, nickname } = message;
    if (typeof device !== 'string' || !device || typeof nickname !== 'string') return;
    for (const [id, entry] of runtime.pendingJoins) {
      if (entry.message.device !== device || entry.message.nickname !== nickname) continue;
      runtime.pendingJoins.delete(id);
      runtime.snapshot = { ...runtime.snapshot, pendingJoins: (runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== id) };
      closeSuperseded(entry.connection, connection);
    }
  };

  runtime.approveJoin = (id) => {
    const entry = runtime.pendingJoins.get(id);
    if (!entry) return;
    runtime.pendingJoins.delete(id);
    const rest = (runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== id);
    runtime.snapshot = { ...runtime.snapshot, pendingJoins: rest };
    const decision = admitPlayer(runtime.snapshot, entry.message);
    if (!decision.ok) {
      setPendingJoins(rest);
      sendJoinFailure(entry.connection, decision.errorCode, decision.errorMessage, decision.closeAfterSend);
      return;
    }
    completeJoin(entry.connection, decision.player, false);
  };

  runtime.rejectJoin = (id) => {
    const entry = runtime.pendingJoins.get(id);
    if (!entry) return;
    runtime.pendingJoins.delete(id);
    setPendingJoins((runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== id));
    sendJoinFailure(entry.connection, 'JOIN_REJECTED', 'The Host declined your request to join.', true);
  };

  // A request still waiting when the Room closes to newcomers could only ever be refused, and the podium shows no
  // queue to decide it in: the phone hears it right away.
  runtime.turnAwayClosed = (next) => {
    if (runtime.pendingJoins.size === 0 || !joinsClosed(next)) return next;
    const waiting = [...runtime.pendingJoins.values()];
    runtime.pendingJoins.clear();
    for (const { connection } of waiting) sendJoinFailure(connection, 'LOBBY_LOCKED', 'This Room has already started.', true);
    return { ...next, pendingJoins: [] };
  };

  const queueJoin = (connection: RoomConnection, message: WireMessage, player: Player) => {
    const entry = { id: player.id, nickname: player.nickname, ...(player.teamId ? { teamId: player.teamId } : {}) };
    runtime.pendingJoins.set(entry.id, { connection, message });
    connection.on('close', () => {
      if (!runtime.pendingJoins.delete(entry.id)) return;
      setPendingJoins((runtime.snapshot.pendingJoins ?? []).filter((person) => person.id !== entry.id));
    });
    setPendingJoins([...(runtime.snapshot.pendingJoins ?? []), entry]);
    void sendSecure(connection, { type: 'JOIN_PENDING' }, key, runtime.peer.id);
  };

  return { sendJoinFailure, completeJoin, queueJoin, replaceRequest };
}
