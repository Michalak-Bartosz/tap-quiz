/**
 * What the judge's phone is shown. The judge is the Host's helper who hears the spoken answer and knows the correct one, so this
 * is the only place the Host-only `parts[].value` leaves the Host. It is built for judge connections alone and never for Players.
 */
import { z } from '../quiz/zod';
import { correctAnswerCode, correctOptions, questionKindOf } from '../quiz/questionTypes';
import { withAllAcceptedAnswers } from '../quiz/translations';
import type { Question, RoomSnapshot } from '../domain';
import { answerTimeMs, isBuzzerQuestion } from './buzzRound';
import { isGettingReady } from './getReady';
import { namesTile, spokenHolder, spokenTarget } from './spoken';
import { verdictsOf } from './correction';

export const judgeViewSchema = z.object({
  /** Where the game is: nothing to judge without an open question somebody answers out loud, and DONE once the podium is up. */
  state: z.enum(['IDLE', 'WAITING', 'HELD', 'DONE']),
  questionIndex: z.int().check(z.nonnegative()),
  attempt: z.int().check(z.nonnegative()),
  questionText: z.optional(z.string().check(z.maxLength(400))),
  holder: z.optional(z.string().check(z.maxLength(60))),
  /** How long the answering Player still has, as of sending; a signal only. */
  answerLeftMs: z.optional(z.number().check(z.nonnegative())),
  /** The whole time `answerLeftMs` is left of, for the bar that drains. */
  answerTotalMs: z.optional(z.number().check(z.positive())),
  /** False when the app scores the answer itself (choice, text, ...): the judge then only watches, with no verdict buttons. */
  manual: z.optional(z.boolean()),
  /** Set when one Player is asked in turn (no buzzer): who that is, so a verdict cannot land on somebody else. */
  askedId: z.optional(z.string().check(z.maxLength(100))),
  parts: z.array(z.object({ id: z.string(), label: z.string(), value: z.string() })).check(z.maxLength(6)),
  shutOut: z.array(z.string().check(z.maxLength(60))).check(z.maxLength(60)),
  /** Spoken verdicts already given that can still be turned around. */
  fixes: z.optional(z.array(z.object({ key: z.string().check(z.maxLength(120)), name: z.string().check(z.maxLength(60)), correct: z.boolean() })).check(z.maxLength(60))),
});
export type JudgeView = z.infer<typeof judgeViewSchema>;

/**
 * The answer to a question a phone would otherwise answer, for a Player who says it out loud. In the order of the quiz, which
 * is the correct one for items to order.
 */
function expectedParts(snapshot: RoomSnapshot, question: Question): JudgeView['parts'] {
  const whole = (value: string) => [{ id: 'answer', label: '', value }];
  switch (questionKindOf(question)) {
    case 'ORDERING':
      return question.options.map((value, index) => ({ id: `item${index}`, label: `${index + 1}.`, value }));
    case 'SLIDER': {
      const { correct = 0, tolerance = 0 } = question.slider ?? {};
      return whole(tolerance > 0 ? `${correct} (±${tolerance})` : String(correct));
    }
    case 'TEXT':
      return whole((withAllAcceptedAnswers(snapshot.quiz, question).acceptedAnswers ?? []).join(' / '));
    case 'MULTI':
      return correctOptions(question).map((index) => ({ id: `item${index}`, label: String.fromCharCode(65 + index), value: question.options[index] }));
    default:
      return whole(question.options[correctAnswerCode(question)]);
  }
}

export function toJudgeView(snapshot: RoomSnapshot, now = Date.now()): JudgeView {
  const fixes = verdictsOf(snapshot).filter((verdict) => verdict.spoken).slice(0, 60)
    .map(({ key, names, correct }) => ({ key, name: names.join(', ').slice(0, 60), correct }));
  return { ...questionView(snapshot, now), ...(fixes.length ? { fixes } : {}) };
}

function questionView(snapshot: RoomSnapshot, now: number): JudgeView {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const base = { questionIndex: snapshot.questionIndex, attempt: snapshot.buzz?.attempt ?? 0, parts: [], shutOut: [] };
  if (snapshot.phase === 'FINAL_PODIUM') return { ...base, state: 'DONE' };
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !question) return { ...base, state: 'IDLE' };
  // Asked alone, a Player without a phone needs a verdict unless the Host can tap the tile they name. Not during the "get ready"
  // countdown: nobody has seen the question yet, and the Host screen takes no verdict either.
  const asked = isGettingReady(snapshot, now) ? undefined : spokenTarget(snapshot);
  if (asked && !namesTile(snapshot)) {
    const running = snapshot.endsAt !== undefined && !snapshot.audioClipActive && snapshot.pausedAt === undefined;
    return {
      ...base,
      state: 'HELD',
      manual: true,
      askedId: asked.id,
      holder: asked.nickname,
      questionText: question.text.slice(0, 400),
      ...(running ? { answerLeftMs: Math.max(0, snapshot.endsAt! - now), answerTotalMs: question.timeLimit * 1000 } : {}),
      parts: expectedParts(snapshot, question),
    };
  }
  if (!snapshot.buzz || !isBuzzerQuestion(snapshot)) return { ...base, state: 'IDLE' };
  const nameOf = (id: string) => snapshot.players.find((person) => person.id === id)?.nickname;
  const holder = snapshot.buzz.holder ? nameOf(snapshot.buzz.holder) : undefined;
  const oral = questionKindOf(question) === 'ORAL';
  // A Player without a phone says the answer to a question the app would otherwise judge: the judge needs it to decide.
  const spoken = !oral && spokenHolder(snapshot) !== undefined;
  return {
    ...base,
    state: snapshot.buzz.step === 'HELD' ? 'HELD' : 'WAITING',
    manual: oral || spoken,
    questionText: question.text.slice(0, 400),
    ...(holder ? { holder } : {}),
    ...(snapshot.buzz.answerBy !== undefined && snapshot.pausedAt === undefined ? { answerLeftMs: Math.max(0, snapshot.buzz.answerBy - now), answerTotalMs: answerTimeMs(snapshot) } : {}),
    parts: spoken ? expectedParts(snapshot, question) : (question.parts ?? []).map((part) => ({ id: part.id, label: part.label, value: part.value })),
    shutOut: snapshot.buzz.blocked.map(nameOf).filter((name): name is string => Boolean(name)),
  };
}
