/**
 * The one place that decides how a question of the open game is answered. The author gives every question its own delivery
 * and the Room's `turn` can override it; everything else (the Host hook, the phones, scoring) asks here instead of reading
 * either of them directly.
 */
import { deliveryOf, hasAnswerTiles, questionKindOf, type Delivery, type RoomSnapshot } from '../domain';
import { hasLives, isAlive, nominationChoices } from './lives';

type RulesView = Pick<RoomSnapshot, 'quiz' | 'questionIndex' | 'players'> & Partial<Pick<RoomSnapshot, 'phase' | 'buzz' | 'review'>> &
  { options?: { turn?: string; lives?: number; buzzerFrom?: number } };

/** Kinds the app can judge itself when a Player takes the floor: a tile, a statement or a typed text. */
export function isAutoJudgedKind(kind: ReturnType<typeof questionKindOf>): boolean {
  return hasAnswerTiles(kind) || kind === 'TEXT';
}

/**
 * How question `index` is answered. A spoken answer always needs the buzzer. Otherwise the Room's `turn` rules: the
 * question's own delivery (`quiz`), everybody (`all`), one Player at a time (`single`, with the last few fighting it out on
 * the buzzer when lives are on) or the buzzer for all (`buzzer`); kinds that cannot buzz fall back to one Player at a time.
 */
export function deliveryAt(snapshot: RulesView, index: number): Delivery {
  const question = snapshot.quiz.questions[index];
  if (!question) return 'all';
  const kind = questionKindOf(question);
  if (kind === 'ORAL') return 'buzzer';
  const turn = snapshot.options?.turn ?? 'quiz';
  if (turn === 'quiz') return deliveryOf(question);
  if (turn === 'all') return 'all';
  if (turn === 'buzzer') return isAutoJudgedKind(kind) ? 'buzzer' : 'single';
  if (index !== snapshot.questionIndex) return 'single';
  // A question that is open, or scored, stays as it was opened: somebody joining, leaving or losing their last life must not
  // move it to or from the buzzer.
  const opened = snapshot.phase === 'QUESTION_ACTIVE' || snapshot.review?.questionIndex === index;
  const onBuzzer = opened ? snapshot.buzz !== undefined : inBuzzPhase(snapshot);
  return onBuzzer ? 'buzzer' : 'single';
}

/** How the open question is answered. */
export function currentDelivery(snapshot: RulesView): Delivery {
  return deliveryAt(snapshot, snapshot.questionIndex);
}

/**
 * The last phase of lives games: with `buzzerFrom` Players or fewer still in the game, a question the app can judge is fought out
 * on the buzzer by those Players instead of being asked of one of them.
 */
export function inBuzzPhase(snapshot: RulesView): boolean {
  if (snapshot.options?.turn !== 'single' || !hasLives(snapshot)) return false;
  const from = snapshot.options?.buzzerFrom ?? 3;
  const alive = snapshot.players.filter(isAlive).length;
  if (from < 2 || alive < 2 || alive > from) return false;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  if (!question) return false;
  return isAutoJudgedKind(questionKindOf(question));
}

/** Whether the Player just asked may pick who is next: only after a correct answer, while the game goes on, the Host allows it and the next question is asked of one Player. */
export function mayNominate(snapshot: Pick<RoomSnapshot, 'players' | 'target' | 'phase' | 'options' | 'finalPodium' | 'quiz' | 'questionIndex'>, playerId: string): boolean {
  if (snapshot.options?.nominate !== true || snapshot.phase !== 'ROUND_SUMMARY' || snapshot.finalPodium) return false;
  if (deliveryAt({ ...snapshot, questionIndex: snapshot.questionIndex + 1 }, snapshot.questionIndex + 1) !== 'single') return false;
  if (snapshot.target !== playerId) return false;
  const person = snapshot.players.find((candidate) => candidate.id === playerId);
  return person !== undefined && person.lastCorrect === true && isAlive(person) && nominationChoices(snapshot.players, playerId).length > 0;
}

