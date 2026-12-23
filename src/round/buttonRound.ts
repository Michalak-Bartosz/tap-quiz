/**
 * What the physical buttons should be doing for the Room as it stands, as pure functions. The buttons follow the same rules as
 * the phones' buzzer: they are open exactly when a claim from their Player would be taken.
 */
import type { RoomSnapshot } from '../domain';
import { claimRefusal, isBuzzerQuestion } from './buzzRound';
import { READY_TOLERANCE_MS, readySecondsLeft } from './getReady';

export type ButtonRound =
  | { kind: 'off' }
  /** A Player with a button has the floor: it stays lit. */
  | { kind: 'lock'; mac: string }
  /** The buzzer is open for these buttons. */
  | { kind: 'open'; macs: string[] }
  /** The "get ready" countdown of a question the buttons will answer: the digit they show. */
  | { kind: 'count'; left: number };

export function buttonRound(snapshot: RoomSnapshot, now: number): ButtonRound {
  const { buzz, players } = snapshot;
  if (!buzz || (snapshot.phase !== 'QUESTION_ACTIVE' && snapshot.phase !== 'ROUND_SUMMARY') || !isBuzzerQuestion(snapshot)) return { kind: 'off' };
  if (buzz.step === 'HELD') {
    const mac = players.find((person) => person.id === buzz.holder)?.button;
    // Without a button there is nothing to light, and a lock that names nobody makes every button show that time ran out.
    return mac ? { kind: 'lock', mac } : { kind: 'off' };
  }
  // The "get ready" countdown: nothing to answer yet, the buttons count with the screen. An auction is for phones only.
  if (snapshot.startTime !== undefined && now < snapshot.startTime) {
    const left = readySecondsLeft(snapshot, now);
    return left && buzz.step === 'ARMED' && !buzz.bid && players.some((person) => person.button) ? { kind: 'count', left } : { kind: 'off' };
  }
  const macs = players.flatMap((person) => person.button && claimRefusal(snapshot, person.id, now) === null ? [person.button] : []);
  return macs.length ? { kind: 'open', macs } : { kind: 'off' };
}

/** When time alone next changes what the buttons should do: the countdown, the reading time, a false start's end, the deadline. */
export function nextButtonChangeAt(snapshot: RoomSnapshot, now: number): number | null {
  const { buzz } = snapshot;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !buzz || buzz.step !== 'ARMED') return null;
  const { startTime } = snapshot;
  // Each digit of the countdown, its end on screen, then the question itself.
  const countdown = startTime === undefined ? [] : [startTime - 2000, startTime - 1000, startTime - READY_TOLERANCE_MS, startTime];
  const times = [...countdown, buzz.opensAt, ...Object.values(buzz.falseStarts ?? {}),
    // The deadline itself still counts, so the buttons close a moment after it.
    snapshot.endsAt === undefined ? undefined : snapshot.endsAt + 1];
  const ahead = times.filter((time): time is number => time !== undefined && time > now);
  return ahead.length ? Math.min(...ahead) : null;
}

/** Whether a press of this Player's closed button is a false start: they pressed while the question was still being read. */
export function isButtonFalseStart(snapshot: RoomSnapshot, playerId: string, now: number): boolean {
  if (snapshot.startTime !== undefined && now < snapshot.startTime) return false;
  return claimRefusal(snapshot, playerId, now) === 'reading';
}
