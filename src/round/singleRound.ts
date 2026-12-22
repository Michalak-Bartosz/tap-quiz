/**
 * The single delivery: one picked Player answers the question, everybody else waits and watches. The target is chosen when the
 * question opens (rotation through the Players, a random one, or, for "Host picks", the rotation until the Host changes it).
 */
import { isAlive, nextAskedPlayer } from './lives';
import { currentDelivery } from './rules';
import { deliveryOf, type Player, type RoomSnapshot } from '../domain';

export function isSingleQuestion(snapshot: Parameters<typeof currentDelivery>[0]): boolean {
  return currentDelivery(snapshot) === 'single';
}

/** Players who can be asked: those still in the game and connected now, or everybody in it when nobody is (the Room is still lobbying). */
function askablePlayers(players: Player[]): Player[] {
  const inGame = players.filter(isAlive);
  const here = inGame.filter((person) => person.connected);
  return here.length > 0 ? here : inGame;
}

/** The Player who answers question `snapshot.questionIndex`; undefined without Players. */
export function pickTarget(snapshot: RoomSnapshot, random: () => number = Math.random): string | undefined {
  const pool = askablePlayers(snapshot.players);
  if (pool.length === 0) return undefined;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (question?.single?.pick === 'random') return pool[Math.floor(random() * pool.length)].id;
  // Follow on from the previous target, so a Player who left (or dropped out) neither repeats a turn nor makes someone else lose theirs.
  if (snapshot.target) return nextAskedPlayer({ players: snapshot.players, target: snapshot.target });
  // First single question after a break: the n-th single question of the game goes to the n-th Player, so nobody is asked twice before everyone was asked once.
  const earlier = snapshot.quiz.questions.slice(0, snapshot.questionIndex).filter((entry) => deliveryOf(entry) === 'single').length;
  return pool[earlier % pool.length].id;
}

/** Whether `playerId` may still be handed the question: only while nobody has answered it yet. */
export function canRetarget(snapshot: RoomSnapshot, playerId: string): boolean {
  return snapshot.phase === 'QUESTION_ACTIVE' && isSingleQuestion(snapshot) && snapshot.target !== playerId &&
    Object.keys(snapshot.answers ?? {}).length === 0 && snapshot.players.some((person) => person.id === playerId);
}
