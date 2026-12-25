import { toPlayerSnapshot } from '../game/roomSnapshots';
import { toJudgeView } from '../round/judgeView';
import { sendSecure } from '../net/transport';
import { teamCountsOf } from './hostJoin';
import type { HostSync } from './hostSync';
import type { HostRuntime } from '../app/types';

/** Everything the Host sends to Players and judges, kept out of the React hook so the hook only decides when to send. */

const send = (runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0], message: unknown) =>
  sendSecure(connection, message, runtime.key, runtime.peer.id);

/** Phones that are connected but not in the Room yet: waiting for approval, choosing a team, or both in turn. */
const waitingConnections = (runtime: HostRuntime) =>
  new Set([...[...runtime.pendingJoins.values()].map((entry) => entry.connection), ...(runtime.teamWatchers?.keys() ?? [])]);

/** The judge's phone gets what it needs to hear the answer and decide; it is not a Player and receives no Player snapshot. */
export function pushJudgeState(runtime: HostRuntime): void {
  if (runtime.judges.size === 0) return;
  const view = toJudgeView(runtime.snapshot);
  for (const connection of runtime.judges) {
    if (connection.open) void send(runtime, connection, { type: 'JUDGE_STATE', view });
  }
}

/** Sends each connected Player their own snapshot, skipping Players whose view did not change. */
export function broadcastPlayerStates(runtime: HostRuntime, sync: HostSync): void {
  const next = runtime.snapshot;
  pushJudgeState(runtime);
  for (const [playerId, connection] of runtime.connections) {
    const connectedPlayer = next.players.find((person) => person.id === playerId);
    const playerSnapshot = connectedPlayer ? toPlayerSnapshot(next, connectedPlayer.token) : null;
    if (!connectedPlayer || !playerSnapshot) continue;
    const serialized = JSON.stringify(playerSnapshot);
    if (sync.lastSent.get(playerId) !== serialized) {
      sync.lastSent.set(playerId, serialized);
      void send(runtime, connection, { type: 'STATE', snapshot: playerSnapshot, sentAt: Date.now() });
    }
  }
  if (runtime.teamWatchers?.size) {
    const counts = teamCountsOf(next);
    const serialized = JSON.stringify(counts);
    for (const [connection, last] of runtime.teamWatchers) {
      if (last === serialized) continue;
      runtime.teamWatchers.set(connection, serialized);
      void send(runtime, connection, { type: 'TEAM_COUNTS', teams: next.teams, teamCounts: counts });
    }
  }
}

/** Tells everyone, including judges and phones still waiting for approval or choosing a team, that the Host ended the room. Resolves once all sends settled. */
export function announceRoomEnded(runtime: HostRuntime): Promise<unknown> {
  return Promise.allSettled([...runtime.connections.values(), ...waitingConnections(runtime), ...runtime.judges].map((connection) =>
    send(runtime, connection, { type: 'SESSION_ENDED', reason: 'HOST_ENDED_EARLY' })));
}

export function sendReplaced(runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0]): Promise<void> {
  return send(runtime, connection, { type: 'SESSION_REPLACED' });
}

export function sendKick(runtime: HostRuntime, connection: Parameters<typeof sendSecure>[0]): Promise<void> {
  return send(runtime, connection, { type: 'KICK' });
}

/**
 * Phones waiting for approval or choosing a team have nothing else from the Host to hear: the ping tells them the link is
 * alive, and its absence that they have to connect again.
 */
export function pingWaiting(runtime: HostRuntime, now: number): void {
  for (const connection of waitingConnections(runtime)) {
    if (connection.open) void send(runtime, connection, { type: 'PING', timestamp: now });
  }
}
