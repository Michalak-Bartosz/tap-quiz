/**
 * The Host's corrections of a judged question: a verdict turned around, a typed answer accepted, a whole question cancelled.
 * The Host's own points (±) are a correction too, kept beside the question's result.
 * A finished round is not patched: it is scored again from how the Room stood before it (`review`), so points, lives, streaks,
 * ranks, the history record and the end of the game always agree with each other.
 */
import { correctAnswerCode, isAnswerCorrect, normalizeAnswerText, questionKindOf, type BuzzAttempt, type Player, type Question, type RoomSnapshot, type RoundAnswerEntry } from '../domain';
import { withAllAcceptedAnswers } from '../quiz/translations';
import { rankPlayers } from '../game/scoring';
import { assignTeams } from '../app/teams';
import { mayNominate } from './rules';
import { scoreRound, type ScoredRound } from './scoreRound';
import { flipDepartedLives, withDepartedLives } from './departedLives';

export type Correction =
  | { kind: 'attempt'; attempt: number; correct: boolean }
  | { kind: 'answers'; playerIds: string[]; correct: boolean }
  | { kind: 'void'; voided: boolean }
  | { kind: 'points'; playerId: string; delta: number };

/** One judged answer the Host can turn around. */
export type Verdict = {
  key: string;
  names: string[];
  correct: boolean;
  /** The typed answer, for a text the app judged. */
  said?: string;
  /** A verdict a person gave on a spoken answer: the judge can correct it too. */
  spoken: boolean;
  /** The correction that turns this verdict around. */
  change: Correction;
};

/** A verdict on a tapped tile is the quiz's own, not anybody's judgement: only spoken, typed and unanswered goes can be turned around. */
function attemptVerdict(snapshot: RoomSnapshot, attempt: BuzzAttempt): Verdict[] {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const person = snapshot.players.find((candidate) => candidate.id === attempt.playerId);
  const kind = questionKindOf(question);
  if (!person || (attempt.answer && kind !== 'TEXT' && !person.noPhone)) return [];
  const correct = attempt.verdict === 'correct';
  return [{
    key: `attempt:${attempt.attempt}`,
    names: [person.nickname],
    correct,
    ...(attempt.answer?.text !== undefined ? { said: attempt.answer.text } : {}),
    spoken: kind === 'ORAL' || person.noPhone === true,
    change: { kind: 'attempt', attempt: attempt.attempt, correct: !correct },
  }];
}

/** Said aloud by one Player at a time, and typed texts, the same text once: rejected ones first, any can be turned around. */
function answerVerdicts(snapshot: RoomSnapshot): Verdict[] {
  const typed = questionKindOf(snapshot.quiz.questions[snapshot.questionIndex]) === 'TEXT';
  const spoken: Verdict[] = [];
  const texts = new Map<string, { verdict: Verdict; playerIds: string[] }>();
  for (const person of snapshot.players) {
    const answer = snapshot.answers?.[person.token];
    const correct = person.lastCorrect;
    if (!answer || correct === undefined) continue;
    if (answer.aloud !== undefined) {
      spoken.push({ key: `player:${person.id}`, names: [person.nickname], correct, spoken: true, change: { kind: 'answers', playerIds: [person.id], correct: !correct } });
    } else if (typed && answer.text !== undefined) {
      const key = `text:${correct}:${normalizeAnswerText(answer.text)}`;
      const group = texts.get(key);
      if (group) {
        group.verdict.names.push(person.nickname);
        group.playerIds.push(person.id);
      } else {
        const playerIds = [person.id];
        texts.set(key, { playerIds, verdict: { key, names: [person.nickname], correct, said: answer.text, spoken: false, change: { kind: 'answers', playerIds, correct: !correct } } });
      }
    }
  }
  return [...spoken, ...[...texts.values()].map((group) => group.verdict).sort((a, b) => Number(a.correct) - Number(b.correct))];
}

/** Whether the question just scored can still be corrected (until the next one opens). */
export function canCorrect(snapshot: Pick<RoomSnapshot, 'phase' | 'review' | 'questionIndex'>): boolean {
  return snapshot.phase === 'ROUND_SUMMARY' && snapshot.review?.questionIndex === snapshot.questionIndex;
}

/** What can be turned around now: in the summary every judged answer, while a buzzer question is open the latest wrong one. */
export function verdictsOf(snapshot: RoomSnapshot): Verdict[] {
  if (snapshot.phase === 'QUESTION_ACTIVE') {
    const last = snapshot.buzz?.attempts[snapshot.buzz.attempts.length - 1];
    return last?.verdict === 'wrong' ? attemptVerdict(snapshot, last) : [];
  }
  if (!canCorrect(snapshot) || snapshot.review?.voided) return [];
  if (snapshot.buzz) return snapshot.buzz.attempts.flatMap((attempt) => attemptVerdict(snapshot, attempt));
  return answerVerdicts(snapshot);
}

/** The finished question with several corrections applied in turn, or null when none of them changes anything. */
export function correctRoundAll(snapshot: RoomSnapshot, changes: readonly Correction[]): ScoredRound | null {
  return changes.reduce<ScoredRound | null>((scored, change) => correctRound(scored?.next ?? snapshot, change) ?? scored, null);
}

/** What the Host can see of a finished question's result, to tell whether corrections left anything different. */
export function outcomeOf(snapshot: RoomSnapshot): string {
  return JSON.stringify([
    snapshot.review?.voided === true,
    snapshot.players.map((person) => [person.id, person.score, person.roundBonus ?? 0]),
    verdictsOf(snapshot).map((verdict) => [verdict.key, verdict.correct]),
  ]);
}

/** The attempt with its verdict turned: a tile named aloud follows the verdict, since the wrong one may have been tapped. */
function judged(question: Question, attempt: BuzzAttempt, correct: boolean): BuzzAttempt {
  const { answer, ...rest } = attempt;
  const verdict = correct ? 'correct' : 'wrong';
  if (!answer || questionKindOf(question) === 'TEXT') return { ...attempt, verdict };
  return { ...rest, verdict, ...(correct ? { answer: { option: correctAnswerCode(question) } } : {}) };
}

/**
 * The goes at the floor after one verdict is turned. A go that is correct after all ends the question there; one that is
 * wrong after all brings back the goes that followed it.
 */
function turnedAttempts(question: Question, current: BuzzAttempt[], original: BuzzAttempt[], attempt: number, correct: boolean): BuzzAttempt[] | null {
  const index = current.findIndex((item) => item.attempt === attempt);
  if (index < 0 || (current[index].verdict === 'correct') === correct) return null;
  const upTo = [...current.slice(0, index), judged(question, current[index], correct)];
  return correct ? upTo : [...upTo, ...original.filter((item) => item.attempt > attempt)];
}

/** "Actually correct" while the buzzer question is still open: the Player wins it, and it is ready to be scored. */
export function overturnWrong(snapshot: RoomSnapshot, change: Correction): RoomSnapshot | null {
  const { buzz } = snapshot;
  if (snapshot.phase !== 'QUESTION_ACTIVE' || !buzz || change.kind !== 'attempt' || !change.correct) return null;
  const last = buzz.attempts[buzz.attempts.length - 1];
  if (last?.attempt !== change.attempt || last.verdict !== 'wrong') return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  return { ...snapshot, buzz: { ...buzz, attempts: [...buzz.attempts.slice(0, -1), judged(question, last, true)] } };
}

/** The phone answers with the Host's verdict on some of them. */
function turnedAnswers(snapshot: RoomSnapshot, playerIds: string[], correct: boolean): Record<string, RoundAnswerEntry> {
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const answers = { ...snapshot.answers };
  for (const person of snapshot.players) {
    const answer = answers[person.token];
    if (!answer || !playerIds.includes(person.id)) continue;
    if (answer.aloud !== undefined) {
      const { selectedOption: _named, ...rest } = answer;
      const option = correct && questionKindOf(question) !== 'TEXT' ? correctAnswerCode(question) : undefined;
      answers[person.token] = { ...rest, aloud: correct, ...(option !== undefined ? { selectedOption: option } : {}) };
    } else {
      const { override: _earlier, ...rest } = answer;
      const appSays = answer.selectedOption !== undefined && isAnswerCorrect(withAllAcceptedAnswers(snapshot.quiz, question), answer.selectedOption, answer.text);
      answers[person.token] = appSays === correct ? rest : { ...rest, override: correct };
    }
  }
  return answers;
}

/**
 * The finished question scored again with one correction; null when there is nothing to change. Whoever joined after it was
 * scored stays out of it, and a Player moved to another team meanwhile is scored in the team they played in.
 */
export function correctRound(snapshot: RoomSnapshot, change: Correction): ReturnType<typeof scoreRound> | null {
  const { review } = snapshot;
  if (!canCorrect(snapshot) || !review) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  let { buzz, answers } = snapshot;
  let voided = review.voided === true;
  const adjustments = { ...review.adjustments };
  if (change.kind === 'points') {
    const person = snapshot.players.find((candidate) => candidate.id === change.playerId);
    if (!person || !review.before[person.id]) return null;
    // Counted from what was really given, and never more taken than the Player has.
    const points = (person.roundBonus ?? 0) + Math.max(-person.score, change.delta);
    if (points === (person.roundBonus ?? 0)) return null;
    if (points) adjustments[person.id] = points;
    else delete adjustments[person.id];
  } else if (change.kind === 'void') {
    if (change.voided === voided) return null;
    voided = change.voided;
  } else if (voided) {
    return null;
  } else if (change.kind === 'attempt') {
    const attempts = buzz && turnedAttempts(question, buzz.attempts, review.attempts ?? buzz.attempts, change.attempt, change.correct);
    if (!buzz || !attempts) return null;
    buzz = { ...buzz, attempts };
  } else {
    answers = turnedAnswers(snapshot, change.playerIds, change.correct);
  }
  const playing = snapshot.players.filter((person) => review.before[person.id]);
  const joinedLater = snapshot.players.filter((person) => !review.before[person.id]);
  // A saved Room drops the keys that had no value, so those are cleared first: "no team points yet" must not keep today's.
  const asPlayed: Player[] = playing.map(({ lives: _lives, streak: _streak, prevRank: _prevRank, teamPoints: _teamPoints, ...person }) => ({
    ...person,
    ...review.before[person.id],
    // An aloud answer's tile follows its verdict.
    ...(answers?.[person.token]?.aloud !== undefined ? { lastAnswer: answers[person.token].selectedOption } : {}),
  }));
  const { finalPodium, nextTarget, ...rest } = snapshot;
  // A finished game that somebody has left since, with one side or none remaining, has nobody to go on with.
  const someoneLeft = Object.keys(review.before).length > playing.filter((person) => !person.left).length;
  const sides = new Set(playing.filter((person) => !person.left).map((person) => snapshot.teamMode ? person.teamId : person.id)).size;
  const scored = scoreRound({
    ...rest,
    phase: 'QUESTION_ACTIVE',
    players: asPlayed,
    answers,
    ...(buzz ? { buzz } : {}),
    startTime: review.startTime,
    answerWindowStartTime: review.answerWindowStartTime,
    endsAt: review.endsAt,
    podiumReadyEmitted: false,
  }, review.scoredAt, { voided, adjustments, over: finalPodium !== undefined && someoneLeft && sides < 2 });
  const teamNow = new Map(playing.flatMap((person) => person.teamId ? [[person.id, person.teamId] as const] : []));
  const players = assignTeams(scored.next, teamNow) ?? scored.next.players;
  const { voided: _was, adjustments: _given, ...kept } = review;
  // A game reopened by the correction goes on without those who left it at the podium.
  const present = [...players, ...joinedLater].filter((person) => scored.finalPodium || !person.left);
  const next: RoomSnapshot = {
    ...scored.next,
    players: joinedLater.length ? rankPlayers(present) : present,
    review: { ...kept, ...(voided ? { voided } : {}), ...(Object.keys(adjustments).length ? { adjustments } : {}) },
  };
  // Who was picked to be asked next stays picked only while the one who picked may still pick.
  if (nextTarget && next.target && mayNominate(next, next.target)) next.nextTarget = nextTarget;
  let corrected = change.kind === 'void' ? flipDepartedLives(next) : next;
  // Those dropped from a reopened game are remembered like anybody who leaves one.
  if (!scored.finalPodium) {
    for (const gone of [...players, ...joinedLater].filter((person) => person.left)) {
      corrected = withDepartedLives(scored.next, corrected, gone.id);
    }
  }
  return { ...scored, next: corrected };
}
