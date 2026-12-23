import { useEffect, useRef, useState } from 'react';
import type { RoomSnapshot } from '../domain';
import type { AppState } from '../app/useAppState';
import { buttonTrouble, observeButtons, type ButtonHealth, type ButtonTrouble } from '../hardware/buttonHealth';
import { releaseStrays, rosterCommands, withButtonName, withButtonsOnline, withoutButton, withPress, type Pairing, type Seats } from '../hardware/buttonPlayers';
import type { MasterCommand, MasterEvent } from '../hardware/protocol';
import { useBuzzerHardware } from '../hardware/useBuzzerHardware';
import type { BuzzClaimContext } from './buzzClaim';
import { useButtonRound } from './useButtonRound';

export type HostButtonsState = Pick<AppState, 'hostRef' | 'hostRuntime' | 'snapshot' | 't'>;
export type HostButtons = ReturnType<typeof useHostButtons>;

/** The Room's physical buttons: the link to the Master, pairing in the lobby and the Master's roster. */
export function useHostButtons(state: HostButtonsState, saveSnapshot: BuzzClaimContext['saveSnapshot'], scheduleBuzzSettle: BuzzClaimContext['scheduleBuzzSettle']) {
  const { hostRef, hostRuntime, snapshot, t } = state;
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const seats = useRef<Seats>(new Map());
  /** The roster arrived since the link came up: before that, nothing is known to change. */
  const synced = useRef(false);
  const held = useRef(new Set<string>());
  const health = useRef<ButtonHealth>(new Map());
  /** When the link came up, for buttons that have not reported since. */
  const readyAt = useRef(0);
  /** Buttons of Players with something to tell the Host about, by MAC. */
  const [troubles, setTroubles] = useState<ReadonlyMap<string, ButtonTrouble>>(new Map());

  const hardware = useBuzzerHardware(Boolean(hostRuntime), (event) => onEvent(event));
  const ready = hardware.status === 'ready';

  const sendAll = (commands: MasterCommand[]) => { for (const command of commands) hardware.send(command); };
  const round = useButtonRound({ hostRef, snapshot, ready, synced, seats, send: hardware.send, saveSnapshot, scheduleBuzzSettle });

  const syncRoster = () => {
    const players = hostRef.current?.snapshot.players;
    if (!players || !synced.current) return;
    const now = new Set(players.flatMap((person) => person.button ? [person.button] : []));
    sendAll(rosterCommands(players, seats.current, [...held.current].filter((mac) => !now.has(mac))));
    held.current = now;
  };

  function stopPairing() {
    if (!pairing) return;
    hardware.send({ cmd: 'join', on: false });
    setPairing(null);
  }

  function startPairing(next: Pairing) {
    const runtime = hostRef.current;
    if (!runtime || !ready) return;
    sendAll(releaseStrays(runtime.snapshot.players, seats.current));
    hardware.send({ cmd: 'join', on: true });
    setPairing(next);
  }

  function pressed(mac: string) {
    const runtime = hostRef.current;
    if (!runtime || !pairing) return;
    const next = withPress(runtime.snapshot, pairing, mac, (number) => t('buttonPlayerName', { number }));
    if (!next) return;
    saveSnapshot(runtime, next);
    // One press gives one Player their button; adding Players goes on until the Host ends it.
    if (pairing.kind === 'assign') stopPairing();
  }

  /** Brings `troubles` and the presence of button-only Players up to date with what was heard. */
  function checkButtons() {
    const runtime = hostRef.current;
    if (!runtime) return;
    const now = Date.now();
    const next = new Map<string, ButtonTrouble>();
    if (ready) {
      for (const { button } of runtime.snapshot.players) {
        const trouble = button && buttonTrouble(health.current, button, readyAt.current, now);
        if (button && trouble) next.set(button, trouble);
      }
    }
    setTroubles((current) => current.size === next.size && [...next].every(([mac, trouble]) => current.get(mac) === trouble) ? current : next);
    const room = withButtonsOnline(runtime.snapshot, (mac) => ready && next.get(mac) !== 'silent');
    if (room !== runtime.snapshot) saveSnapshot(runtime, room);
  }
  // Silence is noticed by time alone; the timer and the port call the latest version.
  const check = useRef(checkButtons);
  check.current = checkButtons;

  /**
   * Reads the Master's roster anew. The buttons Players hold are put back on it, the others can join again, and the round
   * is sent again, since a buzzer closes when its number changes.
   */
  function resync() {
    synced.current = false;
    round.forget();
    hardware.send({ cmd: 'roster' });
  }

  function onEvent(event: MasterEvent) {
    const heard = observeButtons(health.current, event, Date.now());
    const news = heard !== health.current;
    health.current = heard;
    switch (event.event) {
      case 'roster':
        seats.current = new Map(event.players.map((entry) => [entry.mac, { number: entry.player, name: entry.name }]));
        synced.current = true;
        syncRoster();
        round.sync();
        break;
      case 'assigned': seats.current.set(event.mac, { number: event.player, name: event.name }); round.sync(); break;
      case 'joined':
      case 'press':
        if (!pairing) { round.onEvent(event); break; }
        pressed(event.mac);
        // The new Player's name goes to the button at once, before the Room renders.
        syncRoster();
        break;
      case 'armed':
      case 'buzz':
      case 'reset': round.onEvent(event); break;
      // The Master restarted: ask what it still knows.
      case 'ready': resync(); break;
      // Released or cleared on the Master itself. The answer to our own `unassign` names a seat we have already dropped.
      case 'unassigned': if ([...seats.current.values()].some((seat) => seat.number === event.player)) resync(); break;
      case 'roster_cleared': resync(); break;
      // Joining was ended on the Master itself.
      case 'join': if (!event.on) setPairing(null); break;
    }
    if (news) check.current();
  }

  useEffect(() => {
    synced.current = false;
    if (ready) {
      health.current = new Map();
      readyAt.current = Date.now();
      // A reloaded Host may have left joining open.
      hardware.send({ cmd: 'join', on: false });
      hardware.send({ cmd: 'roster' });
      // Batteries and buzzers that are already quiet, without waiting for their next report.
      hardware.send({ cmd: 'list' });
    } else {
      setPairing(null);
    }
  }, [ready]);

  useEffect(() => check.current(), [ready, hostRuntime, snapshot?.players]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => check.current(), 5000);
    return () => window.clearInterval(timer);
  }, [ready]);

  // Names, removed Players and released buttons reach the Master whatever changed them.
  useEffect(syncRoster, [snapshot?.players]);

  useEffect(() => {
    if (snapshot?.phase !== 'LOBBY') stopPairing();
  }, [snapshot?.phase]);

  useEffect(() => {
    if (hostRuntime) return;
    setPairing(null);
    held.current = new Set();
  }, [hostRuntime]);

  const change = (next: (current: RoomSnapshot) => RoomSnapshot | null): boolean => {
    const runtime = hostRef.current;
    const updated = runtime && next(runtime.snapshot);
    if (!runtime || !updated) return false;
    saveSnapshot(runtime, updated);
    return true;
  };

  return {
    supported: hardware.supported && hardware.available,
    status: hardware.status,
    /** A broken or missing link while Players hold buttons: the Host needs to hear of it during the game. */
    down: hardware.supported && hardware.settled && hardware.status !== 'ready' && hardware.status !== 'connecting',
    troubles,
    pairing,
    connect: hardware.connect,
    disconnect: hardware.disconnect,
    startPairing,
    stopPairing,
    remove: (playerId: string) => { change((current) => withoutButton(current, playerId)); },
    /** The Player's button blinks, so that whoever holds it can be told apart. */
    identify: (playerId: string) => {
      const mac = hostRef.current?.snapshot.players.find((person) => person.id === playerId)?.button;
      if (mac) hardware.send({ cmd: 'identify', mac });
    },
    rename: (playerId: string, name: string) => change((current) => withButtonName(current, playerId, name)),
  };
}
