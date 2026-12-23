import { useEffect, useRef, useState, type RefObject } from 'react';
import type { RoomSnapshot } from '../domain';
import type { HostRuntime } from '../app/types';
import type { AppState } from '../app/useAppState';
import { MAX_ANSWER_GRACE_MS } from '../game/answerGrace';
import type { Seats } from '../hardware/buttonPlayers';
import { skipMask, type MasterCommand, type MasterEvent } from '../hardware/protocol';
import { buttonRound, isButtonFalseStart, nextButtonChangeAt } from '../round/buttonRound';
import { markFalseStart } from '../round/buzzRound';
import { submitBuzzClaim, type BuzzClaimContext } from './buzzClaim';

/** The question and attempt a Master round was armed for, and when. */
type Armed = { questionIndex: number; attempt: number; sentAt: number };

/**
 * The buttons during the game: opens, locks and resets the Master's round as the Room's buzzer changes, and turns presses
 * into claims and false starts.
 */
export function useButtonRound({ hostRef, snapshot, ready, synced, seats, send, saveSnapshot, scheduleBuzzSettle }: {
  hostRef: AppState['hostRef'];
  snapshot: AppState['snapshot'];
  ready: boolean;
  /** The Master's roster is known. */
  synced: RefObject<boolean>;
  seats: RefObject<Seats>;
  send: (command: MasterCommand) => void;
} & Pick<BuzzClaimContext, 'saveSnapshot' | 'scheduleBuzzSettle'>) {
  /** What the last command asked for, so that only a change is sent: arming an armed Master starts its round anew. */
  const sent = useRef('off');
  const arming = useRef<Armed | null>(null);
  const rounds = useRef(new Map<number, Armed>());
  const [tick, setTick] = useState(0);

  const sync = () => {
    const room = hostRef.current?.snapshot;
    if (!room || !ready || !synced.current) return;
    const want = buttonRound(room, Date.now());
    const numberOf = (mac: string | undefined) => (mac === undefined ? undefined : seats.current.get(mac)?.number);
    const round = `${room.questionIndex}:${room.buzz?.attempt ?? 0}`;
    // A holder whose button the Master no longer knows is closed like a holder on a phone, further down.
    const holder = want.kind === 'lock' ? numberOf(want.mac) : undefined;
    if (holder !== undefined) {
      const key = `lock:${round}`;
      if (sent.current === key) return;
      sent.current = key;
      send({ cmd: 'lock', player: holder });
      return;
    }
    if (want.kind === 'count') {
      const key = `count:${round}:${want.left}`;
      if (sent.current === key) return;
      sent.current = key;
      send({ cmd: 'count', n: want.left });
      return;
    }
    const open = new Set(want.kind === 'open' ? want.macs.flatMap((mac) => numberOf(mac) ?? []) : []);
    if (open.size === 0) {
      if (sent.current === 'off') return;
      sent.current = 'off';
      send({ cmd: 'reset' });
      return;
    }
    const skip = skipMask([...seats.current.values()].map((seat) => seat.number).filter((number) => !open.has(number)));
    const key = `arm:${round}:${skip}`;
    if (sent.current === key) return;
    sent.current = key;
    arming.current = { questionIndex: room.questionIndex, attempt: room.buzz!.attempt, sentAt: Date.now() };
    send({ cmd: 'arm', host: 1, skip });
  };

  /** The Master forgot its round (it restarted, or the link broke): whatever it should do is sent anew. */
  const forget = () => {
    sent.current = 'off';
    arming.current = null;
    rounds.current.clear();
  };

  function onEvent(event: MasterEvent) {
    const runtime: HostRuntime | null = hostRef.current;
    if (!runtime) return;
    const room: RoomSnapshot = runtime.snapshot;
    const holderOf = (mac: string) => room.players.find((person) => person.button === mac);
    if (event.event === 'armed') {
      if (event.host && arming.current) rounds.current.set(event.round, arming.current);
    } else if (event.event === 'buzz') {
      const armed = rounds.current.get(event.round);
      const person = holderOf(event.mac);
      if (!armed || !person || armed.questionIndex !== room.questionIndex) return;
      const receivedAt = Date.now();
      // Timed by the Master from the moment it armed, so that USB delays and radio retries do not reorder presses.
      const travelMs = Math.min(MAX_ANSWER_GRACE_MS, Math.max(0, receivedAt - (armed.sentAt + event.reaction_ms)));
      submitBuzzClaim({ runtime, saveSnapshot, scheduleBuzzSettle }, { playerId: person.id, attempt: armed.attempt, receivedAt, travelMs, graceMs: travelMs });
    } else if (event.event === 'press') {
      const person = holderOf(event.mac);
      const now = Date.now();
      if (person && isButtonFalseStart(room, person.id, now)) saveSnapshot(runtime, markFalseStart(room, person.id, now), true);
    }
  }

  useEffect(() => {
    if (!ready) {
      forget();
      return;
    }
    sync();
    const room = hostRef.current?.snapshot;
    const now = Date.now();
    const at = room ? nextButtonChangeAt(room, now) : null;
    if (at === null) return;
    const timer = window.setTimeout(() => setTick((value) => value + 1), at - now);
    return () => window.clearTimeout(timer);
  }, [snapshot, ready, tick]);

  return { sync, forget, onEvent };
}
