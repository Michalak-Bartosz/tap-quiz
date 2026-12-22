/**
 * The single delivery: one picked Player answers the question, everybody else waits and watches. The target is chosen when the
 * question opens (rotation through the Players, a random one, or, for "Host picks", the rotation until the Host changes it).
 */
import { isAlive, nextAskedPlayer } from './lives';
import { currentDelivery } from './rules';
import type { RoomSnapshot } from '../domain';

export function isSingleQuestion(snapshot: Parameters<typeof currentDelivery>[0]): boolean {
  return currentDelivery(snapshot) === 'single';
}

/** The Player who answers question `snapshot.questionIndex`: a random one if its author asked for that and the Room sets no order, else the next in turn. */
export function pickTarget(snapshot: RoomSnapshot, random: () => number = Math.random): string | undefined {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (question?.single?.pick === 'random' && snapshot.options?.turn !== 'single') {
    const inGame = snapshot.players.filter(isAlive);
    const here = inGame.filter((person) => person.connected);
    const pool = here.length > 0 ? here : inGame;
    return pool[Math.floor(random() * pool.length)]?.id;
  }
  return nextAskedPlayer(snapshot);
}

/** Whether `playerId` may still be handed the question: only while nobody has answered it yet. */
export function canRetarget(snapshot: RoomSnapshot, playerId: string): boolean {
  return snapshot.phase === 'QUESTION_ACTIVE' && isSingleQuestion(snapshot) && snapshot.target !== playerId &&
    Object.keys(snapshot.answers ?? {}).length === 0 && snapshot.players.some((person) => person.id === playerId);
}
