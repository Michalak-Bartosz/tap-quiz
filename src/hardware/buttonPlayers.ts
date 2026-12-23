/**
 * The Players who hold physical buttons: how a press adds one or hands a button over, and which commands keep the Master's
 * roster matching the Room's. Pure functions; `useHostButtons` wires them to the port.
 */
import { sanitizeNickname, type Player, type RoomSnapshot } from '../domain';
import { nicknameKey } from '../game/nicknameFilter';
import { DEFAULT_ROOM_OPTIONS, MAX_ROOM_PLAYERS } from '../game/roomOptions';
import { deviceName } from './deviceName';
import type { MasterCommand } from './protocol';

/** The Master's roster holds ten buttons, numbered from 1. */
export const MASTER_SEATS = 10;

/** What a press in the lobby is for: a new Player, or the button of a Player who is already in. */
export type Pairing = { kind: 'join' } | { kind: 'assign'; playerId: string };

/** The Master's roster as the Host knows it, by MAC. */
export type Seats = Map<string, { number: number; name: string }>;

const sameName = (a: string, b: string) => nicknameKey(a) === nicknameKey(b);

function buttonOnlyPlayer(snapshot: RoomSnapshot, mac: string, nameOf: (number: number) => string, newId: () => string): Player | null {
  const options = snapshot.options ?? DEFAULT_ROOM_OPTIONS;
  const taken = [...snapshot.players, ...(snapshot.pendingJoins ?? [])];
  if (taken.length >= Math.min(options.maxPlayers, MAX_ROOM_PLAYERS)) return null;
  let number = 1;
  while (taken.some((person) => sameName(person.nickname, nameOf(number)))) number += 1;
  const size = (teamId: string) => snapshot.players.filter((person) => person.teamId === teamId).length;
  const team = snapshot.teamMode ? [...snapshot.teams].sort((a, b) => size(a.id) - size(b.id))[0] : undefined;
  return {
    id: newId(), token: newId(), nickname: nameOf(number), score: 0, connected: true, correctAnswers: 0, reactionMs: 0,
    button: mac, noPhone: true, ...(team ? { teamId: team.id } : {}),
  };
}

/**
 * The Room after a press of the button `mac` while pairing in the lobby, or null when the press changes nothing. A button
 * handed to another Player leaves its holder; a holder who was only that button goes with it.
 */
export function withPress(
  snapshot: RoomSnapshot, pairing: Pairing, mac: string, nameOf: (number: number) => string,
  newId: () => string = () => crypto.randomUUID(),
): RoomSnapshot | null {
  if (snapshot.phase !== 'LOBBY') return null;
  const holder = snapshot.players.find((person) => person.button === mac);
  if (pairing.kind === 'join') {
    const player = holder ? null : buttonOnlyPlayer(snapshot, mac, nameOf, newId);
    return player ? { ...snapshot, players: [...snapshot.players, player] } : null;
  }
  const target = snapshot.players.find((person) => person.id === pairing.playerId);
  if (!target || target.noPhone || target === holder) return null;
  const players = snapshot.players
    .filter((person) => !(person === holder && person.noPhone))
    .map((person) => {
      if (person === target) return { ...person, button: mac };
      if (person !== holder) return person;
      const { button: _button, ...rest } = person;
      return rest;
    });
  return { ...snapshot, players };
}

/** The Room with the button taken from a Player who also has a phone. */
export function withoutButton(snapshot: RoomSnapshot, playerId: string): RoomSnapshot {
  return {
    ...snapshot,
    players: snapshot.players.map((person) => {
      if (person.id !== playerId || person.noPhone) return person;
      const { button: _button, ...rest } = person;
      return rest;
    }),
  };
}

/** The Host names a Player who has no phone to do it; null when the name is too short or taken. */
export function withButtonName(snapshot: RoomSnapshot, playerId: string, name: string): RoomSnapshot | null {
  const nickname = sanitizeNickname(name);
  if (nickname.length < 2 || nickname.length > 20) return null;
  if (snapshot.players.some((person) => person.id !== playerId && sameName(person.nickname, nickname))) return null;
  return { ...snapshot, players: snapshot.players.map((person) => person.id === playerId && person.noPhone ? { ...person, nickname } : person) };
}

/** Players who are only a button are here while their button answers. Returns the same Room when nothing changes. */
export function withButtonsOnline(snapshot: RoomSnapshot, isOnline: (mac: string) => boolean): RoomSnapshot {
  const online = (person: Player) => person.button !== undefined && isOnline(person.button);
  if (!snapshot.players.some((person) => person.noPhone && person.connected !== online(person))) return snapshot;
  return { ...snapshot, players: snapshot.players.map((person) => person.noPhone ? { ...person, connected: online(person) } : person) };
}

/**
 * The commands that make the Master's roster agree with the Players: released buttons leave it, held ones are on it under
 * their Player's name. `seats` is updated as if the Master had already obeyed.
 */
export function rosterCommands(players: readonly Player[], seats: Seats, released: Iterable<string>): MasterCommand[] {
  const commands: MasterCommand[] = [];
  const unassign = (mac: string) => {
    const seat = seats.get(mac);
    if (!seat) return;
    seats.delete(mac);
    commands.push({ cmd: 'unassign', player: seat.number });
  };
  for (const mac of released) unassign(mac);
  const held = new Set(players.map((person) => person.button));
  for (const person of players) {
    const mac = person.button;
    if (!mac) continue;
    const seat = seats.get(mac);
    const name = deviceName(person.nickname) || 'TapQuiz';
    if (seat) {
      if (seat.name === name) continue;
      seats.set(mac, { number: seat.number, name });
      commands.push({ cmd: 'set_name', player: seat.number, name });
      continue;
    }
    const used = new Set([...seats.values()].map((entry) => entry.number));
    let number = 1;
    while (number <= MASTER_SEATS && used.has(number)) number += 1;
    if (number > MASTER_SEATS) {
      // Full of buttons nobody here holds (an earlier game): one of them makes room.
      const stale = [...seats].find(([other]) => !held.has(other));
      if (!stale) continue;
      number = stale[1].number;
      unassign(stale[0]);
    }
    seats.set(mac, { number, name });
    commands.push({ cmd: 'assign', mac, player: number, name });
  }
  return commands;
}

/** Before pairing, buttons nobody here holds leave the Master, so that their next press counts as a new one. */
export function releaseStrays(players: readonly Player[], seats: Seats): MasterCommand[] {
  const held = new Set(players.map((person) => person.button));
  return rosterCommands([], seats, [...seats.keys()].filter((mac) => !held.has(mac)));
}
