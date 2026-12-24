/**
 * What the physical buttons should be doing for the Room as it stands, as pure functions. The buttons follow the same rules as
 * the phones' buzzer: they are open exactly when a claim from their Player would be taken.
 */
import type { RoomSnapshot } from '../domain';
import { claimRefusal, isBuzzerQuestion, winningAttempt } from './buzzRound';
import { isGettingReady, READY_TOLERANCE_MS, readySecondsLeft } from './getReady';

export type ButtonRound =
  | { kind: 'off' }
  /** A Player with a button has the floor, or won the question: it stays lit. */
  | { kind: 'lock'; mac: string }
  /** The buzzer is open for these buttons. */
  | { kind: 'open'; macs: string[] }
  /** The "get ready" countdown of a question the buttons will answer: the digit they show. */
  | { kind: 'count'; left: number };

export function buttonRound(snapshot: RoomSnapshot, now: number): ButtonRound {
  const { buzz, players } = snapshot;
  if (!buzz || (snapshot.phase !== 'QUESTION_ACTIVE' && snapshot.phase !== 'ROUND_SUMMARY') || !isBuzzerQuestion(snapshot)) return { kind: 'off' };
  const scored = snapshot.phase === 'ROUND_SUMMARY';
  if (scored || buzz.step === 'HELD') {
    // A scored question belongs to whoever won it, which the Host's corrections may change; an open one to who has the floor.
    const voided = scored && snapshot.review?.voided === true;
    const lit = !scored ? buzz.holder : voided ? undefined : winningAttempt(buzz)?.playerId;
    const mac = players.find((person) => person.id === lit)?.button;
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

/**
 * What a press of this Player's closed button means. During the reading it is a false start. Just before the buzzer opens
 * it is a claim, like the same tap on a phone. During the "get ready" countdown, and otherwise, nothing.
 */
export function closedButtonPress(snapshot: RoomSnapshot, playerId: string, now: number): 'false-start' | 'claim' | null {
  if (isGettingReady(snapshot, now)) return null;
  const refusal = claimRefusal(snapshot, playerId, now);
  if (refusal === 'reading') return 'false-start';
  return refusal === null ? 'claim' : null;
}
