/**
 * What the judge's phone is shown. The judge is the Host's helper who hears the spoken answer and knows the correct one, so this
 * is the only place the Host-only `parts[].value` leaves the Host. It is built for judge connections alone and never for Players.
 */
import { z } from '../quiz/zod';
import { correctAnswerCode, correctAnswerText, questionKindOf } from '../quiz/questionTypes';
import { deliveryOf, type RoomSnapshot } from '../domain';
import { isBuzzerQuestion } from './buzzRound';
import { spokenHolder } from './spoken';

export const judgeViewSchema = z.object({
  /** Where the game is: nothing to judge outside an open buzzer question, and DONE once the podium is up. */
  state: z.enum(['IDLE', 'WAITING', 'HELD', 'DONE']),
  questionIndex: z.int().check(z.nonnegative()),
  attempt: z.int().check(z.nonnegative()),
  questionText: z.optional(z.string().check(z.maxLength(400))),
  holder: z.optional(z.string().check(z.maxLength(60))),
  /** How long the Player who holds the floor still has to answer, as of sending; a signal only. */
  answerLeftMs: z.optional(z.number().check(z.nonnegative())),
  /** False when the app scores the answer itself (choice, text, ...): the judge then only watches, with no verdict buttons. */
  manual: z.optional(z.boolean()),
  parts: z.array(z.object({ id: z.string(), label: z.string(), value: z.string() })).check(z.maxLength(6)),
  shutOut: z.array(z.string().check(z.maxLength(60))).check(z.maxLength(60)),
});
export type JudgeView = z.infer<typeof judgeViewSchema>;

export function toJudgeView(snapshot: RoomSnapshot, now = Date.now()): JudgeView {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const base = { questionIndex: snapshot.questionIndex, attempt: snapshot.buzz?.attempt ?? 0, parts: [], shutOut: [] };
  if (snapshot.phase === 'FINAL_PODIUM') return { ...base, state: 'DONE' };
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !question || !snapshot.buzz || !isBuzzerQuestion(snapshot) || deliveryOf(question) !== 'buzzer') {
    return { ...base, state: 'IDLE' };
  }
  const nameOf = (id: string) => snapshot.players.find((person) => person.id === id)?.nickname;
  const holder = snapshot.buzz.holder ? nameOf(snapshot.buzz.holder) : undefined;
  const oral = questionKindOf(question) === 'ORAL';
  // A Player without a phone says the answer to a question the app would otherwise judge: the judge needs it to decide.
  const spoken = !oral && spokenHolder(snapshot) !== undefined;
  const expected = spoken ? correctAnswerText(question) ?? question.options[correctAnswerCode(question)] : undefined;
  return {
    ...base,
    state: snapshot.buzz.step === 'HELD' ? 'HELD' : 'WAITING',
    manual: oral || spoken,
    questionText: question.text.slice(0, 400),
    ...(holder ? { holder } : {}),
    ...(snapshot.buzz.answerBy !== undefined ? { answerLeftMs: Math.max(0, snapshot.buzz.answerBy - now) } : {}),
    parts: expected !== undefined ? [{ id: 'answer', label: '', value: expected }] : (question.parts ?? []).map((part) => ({ id: part.id, label: part.label, value: part.value })),
    shutOut: snapshot.buzz.blocked.map(nameOf).filter((name): name is string => Boolean(name)),
  };
}
