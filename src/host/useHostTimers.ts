import { useEffect, useState } from 'react';
import { buttonsInPlay, BUTTON_COLLECT_WINDOW_MS, BUZZ_COLLECT_WINDOW_MS, BUZZER_PING_INTERVAL_MS } from '../game/buzzer';
import { answerGraceMs, pendingGraceMs } from '../game/answerGrace';
import { answerTimeoutAt, closeBidding, isBuzzerQuestion } from '../round/buzzRound';
import { autoEndCloseAt, deadlineCloseAt } from '../round/roundClock';
import { secondsLeft } from '../round/pauseRound';
import { sendSecure } from '../net/transport';
import type { Player, RoomSnapshot } from '../domain';
import type { HostRuntime } from '../app/types';
import type { AppState } from '../app/useAppState';
import { pingWaiting, pushJudgeState } from './hostBroadcast';

/** The countdown the Host shows while a question is open (closing the question is the job of `useRoundClock`). */
export type HostCountdownState = Pick<AppState, 'snapshot' | 'setCountdown' | 'clockOffsetRef' | 'hostRef' | 'hostRuntime'>;

export function useHostCountdown(state: HostCountdownState) {
  const { snapshot, setCountdown, clockOffsetRef, hostRef, hostRuntime } = state;
  useEffect(() => {
    if (!snapshot?.endsAt || snapshot.phase !== 'QUESTION_ACTIVE') return;
    const update = () => setCountdown(secondsLeft(snapshot, Date.now() + clockOffsetRef.current));
    update();
    const interval = window.setInterval(update, 200);
    return () => window.clearInterval(interval);
  }, [snapshot?.endsAt, snapshot?.phase, snapshot?.audioClipActive, snapshot?.pausedAt, snapshot?.buzz?.step]);

  // The end of the "get ready" countdown changes nothing in the Room, so the judge's phone is told of it here.
  useEffect(() => {
    const runtime = hostRef.current;
    const startTime = runtime?.snapshot.startTime;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE' || startTime === undefined || startTime <= Date.now()) return;
    const timer = window.setTimeout(() => pushJudgeState(runtime), startTime - Date.now());
    return () => window.clearTimeout(timer);
  }, [snapshot?.startTime, snapshot?.phase]);

  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const interval = window.setInterval(() => {
      if (runtime.snapshot.phase === 'QUESTION_ACTIVE' && runtime.snapshot.endsAt) {
        setCountdown(secondsLeft(runtime.snapshot, Date.now()));
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [hostRuntime]);
}

/**
 * Closing the open question: at its deadline plus the longest grace of a Player who has not answered yet (so a late-arriving
 * answer can still be recorded; each Player's own grace still decides whether theirs counts), or early, after a short visible
 * pause, once every connected Player has answered. Any change (a new answer, a Player joining) restarts the early-end pause,
 * so a changed answer cancels it. One timer, set for whichever of the two comes first; the grace is read again when it fires.
 * Returns the pause before an early end, for the Host's progress hint.
 */
export type RoundClockState = Pick<AppState, 'snapshot' | 'hostRef' | 'clockOffsetRef'>;

export function useRoundClock(state: RoundClockState, finishRound: (runtime: HostRuntime) => void): number | null {
  const { snapshot, hostRef, clockOffsetRef } = state;
  const [autoEndMs, setAutoEndMs] = useState<number | null>(null);
  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime || runtime.snapshot.phase !== 'QUESTION_ACTIVE') {
      setAutoEndMs(null);
      return;
    }
    const autoEndAt = autoEndCloseAt(runtime.snapshot, Date.now() + clockOffsetRef.current);
    setAutoEndMs(autoEndAt === null ? null : Math.max(0, autoEndAt - (Date.now() + clockOffsetRef.current)));
    let timer: number | undefined;
    const tick = () => {
      if (hostRef.current !== runtime) return;
      // Claims still being collected settle first: one of them may take the floor and keep the question open.
      if (runtime.buzzTimer !== undefined) {
        timer = window.setTimeout(tick, BUZZ_COLLECT_WINDOW_MS);
        return;
      }
      const now = Date.now();
      // A press made in time still needs a moment to arrive from the button.
      const buttonGrace = runtime.snapshot.buzz && buttonsInPlay(runtime.snapshot.players) ? BUTTON_COLLECT_WINDOW_MS : 0;
      const deadlineAt = deadlineCloseAt(runtime.snapshot, Math.max(pendingGraceMs(runtime), buttonGrace));
      const due = Math.min(deadlineAt ?? Infinity, autoEndAt === null ? Infinity : autoEndAt - clockOffsetRef.current);
      if (due === Infinity) return;
      if (now >= due) {
        setAutoEndMs(null);
        finishRound(runtime);
        return;
      }
      timer = window.setTimeout(tick, due - now);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [snapshot?.players, snapshot?.answers, snapshot?.phase, snapshot?.endsAt, snapshot?.audioClipActive, snapshot?.pausedAt, (snapshot as RoomSnapshot | null)?.target, (snapshot as RoomSnapshot | null)?.clipPending]);
  return autoEndMs;
}

/** On a buzzer question the app judges itself, no answer within the time to answer is a wrong answer. */
export function useAnswerTimeout(state: Pick<AppState, 'snapshot' | 'hostRef'>, onTimeout: () => void) {
  const { snapshot, hostRef } = state;
  const buzz = snapshot?.buzz;
  useEffect(() => {
    const runtime = hostRef.current;
    const holder = runtime?.snapshot.buzz?.holder;
    if (!runtime || !holder) return;
    const due = () => answerTimeoutAt(runtime.snapshot, answerGraceMs(runtime.rttSamples.get(holder)));
    const at = due();
    if (at === null) return;
    const timer = window.setTimeout(() => { if (hostRef.current === runtime && due() !== null) onTimeout(); }, Math.max(0, at - Date.now()));
    return () => window.clearTimeout(timer);
  }, [snapshot?.phase, snapshot?.questionIndex, snapshot?.pausedAt, buzz?.step, buzz?.attempt, buzz?.answerBy]);
}

/**
 * Pings every Player (every 5 s, every second while a buzzer question is open, so the round-trip estimates that order the
 * claims are fresh), marks the silent ones offline, and ends a buzzer auction on time instead of on the next check.
 */
export type HostHeartbeatState = Pick<AppState, 'hostRef' | 'hostRuntime'>;

export function useHostHeartbeat(
  state: HostHeartbeatState,
  updatePlayerConnections: (runtime: HostRuntime, players: Player[]) => void,
  saveSnapshot: (runtime: HostRuntime, next: RoomSnapshot) => void,
) {
  const { hostRef, hostRuntime } = state;
  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    let lastPing = 0;
    const interval = window.setInterval(() => {
      const now = Date.now();
      const buzzerOpen = runtime.snapshot.phase === 'QUESTION_ACTIVE' && isBuzzerQuestion(runtime.snapshot);
      const pingEvery = buzzerOpen ? BUZZER_PING_INTERVAL_MS : 5_000;
      if (now - lastPing < pingEvery - 100) return;
      lastPing = now;
      for (const [playerId, connection] of runtime.connections) {
        if (!connection.open) continue;
        const lastPong = runtime.lastPong.get(playerId) ?? 0;
        const player = runtime.snapshot.players.find((person) => person.id === playerId);
        if (player?.connected && now - lastPong >= 10_000) {
          updatePlayerConnections(runtime, runtime.snapshot.players.map((person) =>
            person.id === playerId ? { ...person, connected: false } : person));
        }
        void sendSecure(connection, { type: 'PING', timestamp: now }, runtime.key, runtime.peer.id);
      }
      pingWaiting(runtime, now);
      // Doubles as the judge's heartbeat: a phone that hears nothing for a while knows the link is dead.
      pushJudgeState(runtime);
    }, 1_000);
    const auction = window.setInterval(() => {
      const bid = runtime.snapshot.phase === 'QUESTION_ACTIVE' ? runtime.snapshot.buzz?.bid : undefined;
      if (bid && !bid.done && runtime.snapshot.pausedAt === undefined && Date.now() >= bid.endsAt) saveSnapshot(runtime, closeBidding(runtime.snapshot));
    }, 250);
    return () => { window.clearInterval(interval); window.clearInterval(auction); };
  }, [hostRuntime, updatePlayerConnections]);
}
