import { useEffect, useRef, useState } from 'react';
import type { RoomSnapshot } from '../domain';
import type { HostRuntime } from '../app/types';
import type { AppState } from '../app/useAppState';
import { releaseStrays, rosterCommands, withButtonName, withButtonsOnline, withoutButton, withPress, type Pairing, type Seats } from '../hardware/buttonPlayers';
import type { MasterCommand, MasterEvent } from '../hardware/protocol';
import { useBuzzerHardware } from '../hardware/useBuzzerHardware';

export type HostButtonsState = Pick<AppState, 'hostRef' | 'hostRuntime' | 'snapshot' | 't'>;
export type HostButtons = ReturnType<typeof useHostButtons>;

/** The Room's physical buttons: the link to the Master, pairing in the lobby and the Master's roster. */
export function useHostButtons(state: HostButtonsState, saveSnapshot: (runtime: HostRuntime, next: RoomSnapshot) => void) {
  const { hostRef, hostRuntime, snapshot, t } = state;
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const seats = useRef<Seats>(new Map());
  /** The roster arrived since the link came up: before that, nothing is known to change. */
  const synced = useRef(false);
  const held = useRef(new Set<string>());

  const hardware = useBuzzerHardware(Boolean(hostRuntime), (event) => onEvent(event));
  const ready = hardware.status === 'ready';

  const sendAll = (commands: MasterCommand[]) => { for (const command of commands) hardware.send(command); };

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

  function onEvent(event: MasterEvent) {
    switch (event.event) {
      case 'roster':
        seats.current = new Map(event.players.map((entry) => [entry.mac, { number: entry.player, name: entry.name }]));
        synced.current = true;
        syncRoster();
        break;
      case 'assigned': seats.current.set(event.mac, { number: event.player, name: event.name }); break;
      case 'joined':
      case 'press':
        pressed(event.mac);
        // The new Player's name goes to the button at once, before the Room renders.
        syncRoster();
        break;
      // The Master restarted: ask what it still knows.
      case 'ready': synced.current = false; hardware.send({ cmd: 'roster' }); break;
      // Joining was ended on the Master itself.
      case 'join': if (!event.on) setPairing(null); break;
    }
  }

  useEffect(() => {
    synced.current = false;
    if (ready) {
      // A reloaded Host may have left joining open.
      hardware.send({ cmd: 'join', on: false });
      hardware.send({ cmd: 'roster' });
    } else {
      setPairing(null);
    }
  }, [ready]);

  useEffect(() => {
    const runtime = hostRef.current;
    if (!runtime) return;
    const next = withButtonsOnline(runtime.snapshot, ready);
    if (next !== runtime.snapshot) saveSnapshot(runtime, next);
  }, [ready, hostRuntime, snapshot?.players]);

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
    pairing,
    connect: hardware.connect,
    disconnect: hardware.disconnect,
    startPairing,
    stopPairing,
    remove: (playerId: string) => { change((current) => withoutButton(current, playerId)); },
    rename: (playerId: string, name: string) => change((current) => withButtonName(current, playerId, name)),
  };
}
