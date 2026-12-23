import { describe, expect, it } from 'vitest';
import type { Player, RoomSnapshot } from '../domain';
import { everyActivePlayerAnswered, toPlayerSnapshot } from '../game/roomSnapshots';
import { withJoinedPlayer } from '../host/hostJoin';
import { releaseStrays, rosterCommands, withButtonName, withButtonsOnline, withoutButton, withPress, type Seats } from './buttonPlayers';

const person = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });
const room = (players: Player[], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  phase: 'LOBBY', questionIndex: 0, players, teams: [], teamMode: false, roundAnswers: 0,
  quiz: { id: 'q', title: 'q', description: '', questions: [] }, ...extra,
} as RoomSnapshot);
const nameOf = (number: number) => `Button ${number}`;
let made = 0;
const newId = () => `id${(made += 1)}`;

describe('withPress', () => {
  it('adds a button-only Player under the first free name, once per button, into the smaller team', () => {
    const teams = [{ id: 'a', name: 'A', color: '#000' }, { id: 'b', name: 'B', color: '#111' }];
    const start = room([person('Ola', { teamId: 'a' }), person('Button 1', { teamId: 'a' })], { teamMode: true, teams });
    const next = withPress(start, { kind: 'join' }, 'M1', nameOf, newId)!;
    expect(next.players[2]).toMatchObject({ nickname: 'Button 2', button: 'M1', noPhone: true, teamId: 'b', connected: true });
    expect(withPress(next, { kind: 'join' }, 'M1', nameOf, newId)).toBeNull();
  });

  it('adds nobody past the Room limit or outside the lobby', () => {
    expect(withPress(room([person('a')], { options: { maxPlayers: 1 } as RoomSnapshot['options'] }), { kind: 'join' }, 'M1', nameOf)).toBeNull();
    expect(withPress(room([], { phase: 'ROUND_SUMMARY' }), { kind: 'join' }, 'M1', nameOf)).toBeNull();
  });

  it('hands a button to a phone Player and drops the Player who was only that button', () => {
    const start = room([person('Ola'), person('Button 1', { button: 'M1', noPhone: true }), person('Jan', { button: 'M2' })]);
    const next = withPress(start, { kind: 'assign', playerId: 'Ola' }, 'M1', nameOf)!;
    expect(next.players.map((p) => [p.id, p.button])).toEqual([['Ola', 'M1'], ['Jan', 'M2']]);
    const moved = withPress(next, { kind: 'assign', playerId: 'Ola' }, 'M2', nameOf)!;
    expect(moved.players.map((p) => [p.id, p.button])).toEqual([['Ola', 'M2'], ['Jan', undefined]]);
    expect(withPress(moved, { kind: 'assign', playerId: 'Ola' }, 'M2', nameOf)).toBeNull();
  });
});

describe('the Room with buttons', () => {
  const start = room([person('Ola', { button: 'M1' }), person('Button 1', { button: 'M2', noPhone: true })]);

  it('takes a button back only from a Player with a phone', () => {
    expect(withoutButton(start, 'Ola').players[0].button).toBeUndefined();
    expect(withoutButton(start, 'Button 1').players[1].button).toBe('M2');
  });

  it('renames a button-only Player to a free name', () => {
    expect(withButtonName(start, 'Button 1', '  Babcia ')!.players[1].nickname).toBe('Babcia');
    expect(withButtonName(start, 'Button 1', 'ola')).toBeNull();
    expect(withButtonName(start, 'Button 1', 'x')).toBeNull();
  });

  it('follows the link for button-only Players alone', () => {
    const away = withButtonsOnline(start, () => false);
    expect(away.players.map((p) => p.connected)).toEqual([true, false]);
    expect(withButtonsOnline(away, () => false)).toBe(away);
    expect(withButtonsOnline(away, (mac) => mac === 'M2').players[1].connected).toBe(true);
  });

  it('keeps a disconnected button Player, and the button of a ghost who joins again', () => {
    const away = withButtonsOnline(start, () => false);
    expect(withJoinedPlayer(away, person('new', { nickname: 'Button 1' }))).toHaveLength(3);
    const ghost = room([person('Ola', { button: 'M1', connected: false })]);
    expect(withJoinedPlayer(ghost, person('new', { nickname: 'Ola' }))).toEqual([expect.objectContaining({ id: 'new', button: 'M1' })]);
  });

  it('does not wait for a phone answer from a button, and tells phones nothing about buttons', () => {
    const open = room(start.players, { phase: 'QUESTION_ACTIVE', answers: { 't-Ola': { selectedOption: 0, timestamp: 1, answeredDuringAudioClip: false } } });
    expect(everyActivePlayerAnswered(open)).toBe(true);
    const seen = toPlayerSnapshot(start, 't-Ola')!;
    expect(JSON.stringify(seen)).not.toMatch(/M1|M2|noPhone/);
  });
});

describe('the Master roster', () => {
  const seats = (): Seats => new Map([['M1', { number: 1, name: 'Gracz 1' }], ['OLD', { number: 2, name: 'Zed' }]]);

  it('names held buttons, assigns missing ones to free numbers and releases dropped ones', () => {
    const known = seats();
    const players = [person('Ola', { button: 'M1' }), person('Jan', { button: 'M3' })];
    expect(rosterCommands(players, known, ['OLD'])).toEqual([
      { cmd: 'unassign', player: 2 },
      { cmd: 'set_name', player: 1, name: 'Ola' },
      { cmd: 'assign', mac: 'M3', player: 2, name: 'Jan' },
    ]);
    expect(rosterCommands(players, known, [])).toEqual([]);
  });

  it('clears buttons nobody holds before pairing, or when the Master is full', () => {
    expect(releaseStrays([person('Ola', { button: 'M1' })], seats())).toEqual([{ cmd: 'unassign', player: 2 }]);
    const full: Seats = new Map(Array.from({ length: 10 }, (_, i) => [`X${i + 1}`, { number: i + 1, name: 'x' }]));
    expect(rosterCommands([person('Ola', { button: 'M1' })], full, [])).toEqual([
      { cmd: 'unassign', player: 1 }, { cmd: 'assign', mac: 'M1', player: 1, name: 'Ola' },
    ]);
  });
});
