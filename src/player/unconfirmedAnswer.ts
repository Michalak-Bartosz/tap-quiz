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

export function rememberUnconfirmedAnswer(answer: UnconfirmedAnswer): void {
  current = answer;
}

export function clearUnconfirmedAnswer(): void {
  current = null;
}

/**
 * Compares the remembered answer with a fresh snapshot of the Host. Returns the answer to send again, or null when
 * nothing is owed: the Host already has it, the question is over, or the lock rule forbids a second answer.
 */
export function answerToResend(
  snapshot: { phase: string; game?: number; questionIndex: number; answerLocked?: boolean; self: { id: string; lastAnswer?: number; lastAnswerText?: string } },
): UnconfirmedAnswer | null {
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
  return pending;
}
