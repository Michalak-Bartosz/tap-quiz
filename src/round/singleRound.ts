/**
 * The single delivery: one picked Player answers the question, everybody else waits and watches. The target is chosen when the
 * question opens (rotation through the Players, a random one, or, for "Host picks", the rotation until the Host changes it).
 */
import { inBuzzPhase } from './oneOfTen';
import { deliveryOf, type Player, type RoomSnapshot } from '../domain';

export function isSingleQuestion(snapshot: Pick<RoomSnapshot, 'quiz' | 'questionIndex' | 'players'> & { options?: { format?: string; buzzerFrom?: number } }): boolean {
  if (snapshot.options?.format === 'oneOfTen') return !inBuzzPhase(snapshot);
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  return question !== undefined && deliveryOf(question) === 'single';
}

/** Players who can be asked: those connected now, or everybody when nobody is (the Room is still lobbying). */
export function askablePlayers(players: Player[]): Player[] {
  const here = players.filter((person) => person.connected);
  return here.length > 0 ? here : players;
}

/** The Player who answers question `snapshot.questionIndex`; undefined without Players. */
export function pickTarget(snapshot: RoomSnapshot, random: () => number = Math.random): string | undefined {
  const pool = askablePlayers(snapshot.players);
  if (pool.length === 0) return undefined;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (question?.single?.pick === 'random') return pool[Math.floor(random() * pool.length)].id;
  // Rotation: the n-th single question of the game goes to the n-th Player, so nobody is asked twice before everyone was asked once.
  const earlier = snapshot.quiz.questions.slice(0, snapshot.questionIndex).filter((entry) => deliveryOf(entry) === 'single').length;
  return pool[earlier % pool.length].id;
}

/** Whether `playerId` may still be handed the question: only while nobody has answered it yet. */
export function canRetarget(snapshot: RoomSnapshot, playerId: string): boolean {
  return snapshot.phase === 'QUESTION_ACTIVE' && isSingleQuestion(snapshot) && snapshot.target !== playerId &&
    Object.keys(snapshot.answers ?? {}).length === 0 && snapshot.players.some((person) => person.id === playerId);
}
