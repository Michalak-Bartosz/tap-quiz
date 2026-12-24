import { describe, expect, it } from 'vitest';
import type { Player, RoomSnapshot } from '../domain';
import { joiningLives, teamLivesLeft, withDepartedLives, withoutDepartedRecord } from './departedLives';
import { withStartingLives } from './lives';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

const room = (players: Player[], extra: Partial<RoomSnapshot> = {}) =>
  ({ phase: 'ROUND_SUMMARY', players, teams: [], teamMode: false, options: { lives: 3 }, ...extra }) as RoomSnapshot;

const leave = (before: RoomSnapshot, id: string) =>
  withDepartedLives(before, { ...before, players: before.players.filter((person) => person.id !== id) }, id);

describe('lives of somebody who leaves and comes back', () => {
  const left = leave(room([player('Ola', { lives: 1, device: 'phone-1' }), player('Jan', { lives: 3 })]), 'Ola');

  it('are recognised by the phone, whatever the name, and by the name from another phone', () => {
    expect(joiningLives(left, { nickname: 'Ula', device: 'phone-1' })).toEqual({ returningLives: 1 });
    expect(joiningLives(left, { nickname: 'ola', device: 'phone-2' })).toEqual({ returningLives: 1 });
    expect(joiningLives(left, { nickname: 'Ula', device: 'phone-2' })).toEqual({});
  });

  it('put somebody who had none out at once', () => {
    const out = leave(room([player('Ola', { lives: 0 }), player('Jan', { lives: 3 })]), 'Ola');
    expect(joiningLives(out, { nickname: 'Ola' })).toEqual({ lives: 0 });
  });

  it('are given at the next question in place of a full set, and survive leaving again before that', () => {
    const back = player('Ola2', { returningLives: 1 });
    expect(withStartingLives([back], 3)[0].lives).toBe(1);
    expect(leave(room([back, player('Jan', { lives: 3 })]), 'Ola2').departed).toEqual([{ nickname: 'ola2', lives: 1 }]);
  });

  it('are forgotten once the Player is back', () => {
    expect(withoutDepartedRecord(left, player('Ola', { device: 'phone-1' })).departed).toEqual([]);
    expect(withoutDepartedRecord(left, player('Ula')).departed).toHaveLength(1);
  });

  it('are not kept in a game without lives or once the game has a podium', () => {
    expect(leave(room([player('Ola', { lives: 1 })], { options: undefined }), 'Ola').departed).toBeUndefined();
    const finished = room([player('Ola', { lives: 1 })]);
    expect(withDepartedLives(finished, finished, 'Ola').departed).toBeUndefined();
  });
});

describe('lives of a team whose members leave', () => {
  const teams = [{ id: 'red', name: 'Red', color: '#f00' }, { id: 'blue', name: 'Blue', color: '#00f' }];
  const team = (players: Player[]) => room(players, { teamMode: true, teams });

  it('stay with the members who remain, waiting ones included', () => {
    const shared = leave(team([player('Ola', { teamId: 'red', lives: 1 }), player('Jan', { teamId: 'red', lives: 1 })]), 'Ola');
    expect(shared.departed).toBeUndefined();
    const waiting = leave(team([player('Ola', { teamId: 'red', lives: 1 }), player('Jan', { teamId: 'red' })]), 'Ola');
    expect(waiting.players[0].returningLives).toBe(1);
  });

  it('are kept for the team when nobody is left in it, whoever joins', () => {
    const emptied = leave(team([player('Ola', { teamId: 'red', lives: 0 }), player('Jan', { teamId: 'blue', lives: 3 })]), 'Ola');
    expect(teamLivesLeft(emptied, 'red')).toBe(0);
    expect(joiningLives(emptied, { nickname: 'New', teamId: 'red' })).toEqual({ lives: 0 });
    expect(joiningLives(emptied, { nickname: 'Ola', teamId: 'blue' })).toEqual({});
    expect(withoutDepartedRecord(emptied, player('New', { teamId: 'red' })).departed).toEqual([]);
  });
});
