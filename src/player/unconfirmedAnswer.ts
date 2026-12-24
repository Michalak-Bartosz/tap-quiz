/**
 * The last answer this phone sent that the Host has not yet confirmed in a state update. A data channel can be dead
 * for many seconds before the phone notices, so a tap in that window is lost silently. After the phone reconnects,
 * the answer is sent again when the Host does not have it.
 */
export type UnconfirmedAnswer = {
  /** Who tapped it: whoever was removed, or moved to another Room, joins as somebody new and has answered nothing. */
  playerId: string;
  game?: number;
  questionIndex: number;
  option: number;
  text?: string;
};

let current: UnconfirmedAnswer | null = null;
/** A paused question, or one waiting for its clip, takes no answer: the remembered one waits until it runs. */
let held = false;

export function rememberUnconfirmedAnswer(answer: UnconfirmedAnswer): void {
  current = answer;
  held = false;
}

export function clearUnconfirmedAnswer(): void {
  current = null;
}

type Snapshot = { phase: string; game?: number; questionIndex: number; pausedAt?: number; clipPending?: boolean; answerLocked?: boolean; self: { id: string; lastAnswer?: number; lastAnswerText?: string } };

const isHeld = (snapshot: Snapshot) => snapshot.pausedAt !== undefined || snapshot.clipPending === true;

/**
 * Compares the remembered answer with a fresh snapshot of the Host. Returns the answer to send again, or null when
 * nothing is owed: the Host already has it, the question is over, the lock rule forbids a second answer, or the question
 * is paused or waits for its clip, as after the Host reloads (then `answerAfterPause` hands it out once it runs again).
 */
export function answerToResend(snapshot: Snapshot): UnconfirmedAnswer | null {
  const pending = current;
  if (!pending) return null;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.questionIndex !== pending.questionIndex || snapshot.game !== pending.game || snapshot.self.id !== pending.playerId) {
    current = null;
    return null;
  }
  const { lastAnswer, lastAnswerText } = snapshot.self;
  if (lastAnswer === pending.option && (pending.text === undefined || lastAnswerText === pending.text)) {
    current = null;
    return null;
  }
  if (snapshot.answerLocked === true && lastAnswer !== undefined) {
    current = null;
    return null;
  }
  held = isHeld(snapshot);
  return held ? null : pending;
}

/**
 * For each state update on a connection that stays up: an answer the Host did not get before pausing is noted, and
 * returned once the question runs again. Otherwise null: an answer just sent is not sent twice.
 */
export function answerAfterPause(snapshot: Snapshot): UnconfirmedAnswer | null {
  return isHeld(snapshot) || held ? answerToResend(snapshot) : null;
}

/**
 * The answer the phone goes on showing although this state does not carry it: the state left the Host before the tap got
 * there (every other Player's answer sends one). Null once the Host has it, and while the question takes no answer.
 */
export function answerInFlight(snapshot: Snapshot): UnconfirmedAnswer | null {
  return isHeld(snapshot) ? null : answerToResend(snapshot);
}
