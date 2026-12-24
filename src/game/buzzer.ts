/**
 * Fair arbitration of buzzer claims, as pure functions. The Host is the only authority: it orders claims by the time it
 * received them minus half of the Player's measured round trip (the time the tap spent travelling), never by a timestamp
 * the phone sends. Claims that land within a tie window of each other are settled by score (the Player behind wins), then
 * by chance. A claim carries the attempt number of the round, so a late claim from an earlier attempt (before an error
 * restarted the clip) is refused.
 */
import { MAX_ANSWER_GRACE_MS } from './answerGrace';

/** Claims whose corrected times differ by less than this are a tie. */
const BUZZ_TIE_WINDOW_MS = 30;
/** After the first claim of an attempt the Host waits this long for claims that were tapped earlier but travel slower. */
export const BUZZ_COLLECT_WINDOW_MS = 60;
/** The same window while physical buttons play: their radio may retry a press for about 120 ms. */
export const BUTTON_COLLECT_WINDOW_MS = 150;

/** Whether a physical button can claim the floor in this Room. */
export function buttonsInPlay(players: ReadonlyArray<{ button?: string; noPhone?: boolean; connected: boolean }>): boolean {
  return players.some((person) => person.button !== undefined && (!person.noPhone || person.connected));
}

/** Ping interval (ms) the Host uses while a buzzer round is open, so round-trip estimates stay fresh; otherwise the normal one. */
export const BUZZER_PING_INTERVAL_MS = 1000;

export const BUZZ_CLAIM = 'BUZZ_CLAIM';

/** Names one go at buzzing in on a phone: a new attempt, or a new try after a false start, is a new go. */
export function buzzKeyOf(snapshot: { game?: number; questionIndex: number; buzz?: { attempt: number; lockedUntil?: number } }): string {
  return `${snapshot.game ?? 0}:${snapshot.questionIndex}:${snapshot.buzz?.attempt ?? 0}:${snapshot.buzz?.lockedUntil ?? 0}`;
}

/** One half of the median round trip in ms: how long a tap is estimated to have travelled. Unknown round trip counts as 0. */
export function halfRttMs(samples: readonly number[] | undefined): number {
  if (!samples || samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  // A stalled link must not let a Player claim to have tapped seconds before everyone else.
  return Math.min(MAX_ANSWER_GRACE_MS, Math.max(0, median)) / 2;
}

export type BuzzClaim = {
  playerId: string;
  attempt: number;
  /** Host clock when the claim arrived. */
  receivedAt: number;
  /** Half of the Player's median round trip. */
  travelMs: number;
  /** The Player's (or team's) score, the tie-break: lower wins. */
  score: number;
};

/** When the Player is estimated to have tapped, on the Host's clock. */
export function tappedAt(claim: Pick<BuzzClaim, 'receivedAt' | 'travelMs'>): number {
  return claim.receivedAt - claim.travelMs;
}

export type BuzzRound = {
  /** The question this attempt belongs to (set by the Host, which owns the question index). */
  questionIndex?: number;
  attempt: number;
  /** Players who may not claim in this attempt (an earlier error, or a false start). */
  blocked: readonly string[];
  claims: readonly BuzzClaim[];
};

export type ClaimRefusal = 'stale-attempt' | 'blocked' | 'duplicate';

export function openBuzzRound(attempt: number, blocked: readonly string[] = []): BuzzRound {
  return { attempt, blocked, claims: [] };
}

/** Records a claim, or says why it does not count. */
export function addClaim(round: BuzzRound, claim: BuzzClaim): { round: BuzzRound } | { refused: ClaimRefusal } {
  if (claim.attempt !== round.attempt) return { refused: 'stale-attempt' };
  if (round.blocked.includes(claim.playerId)) return { refused: 'blocked' };
  if (round.claims.some((existing) => existing.playerId === claim.playerId)) return { refused: 'duplicate' };
  return { round: { ...round, claims: [...round.claims, claim] } };
}

/** The time at which the Host should settle the attempt, or null while nobody has claimed. */
export function settleAt(round: BuzzRound, collectMs = BUZZ_COLLECT_WINDOW_MS): number | null {
  if (round.claims.length === 0) return null;
  return Math.min(...round.claims.map((claim) => claim.receivedAt)) + collectMs;
}

/** The winning claim of the attempt, or null without claims. `random` only breaks exact ties in score. */
export function pickWinner(round: BuzzRound, random: () => number = Math.random, tieWindowMs = BUZZ_TIE_WINDOW_MS): BuzzClaim | null {
  if (round.claims.length === 0) return null;
  const earliest = Math.min(...round.claims.map(tappedAt));
  const contenders = round.claims.filter((claim) => tappedAt(claim) - earliest < tieWindowMs);
  const lowest = Math.min(...contenders.map((claim) => claim.score));
  const behind = contenders.filter((claim) => claim.score === lowest);
  return behind[Math.min(behind.length - 1, Math.floor(random() * behind.length))];
}

/** A well-formed BUZZ_CLAIM from a phone: the question and attempt it is for. Anything else is ignored. */
export function parseBuzzClaim(message: Record<string, unknown>): { questionIndex: number; attempt: number } | null {
  const { questionIndex, attempt } = message;
  if (message.type !== BUZZ_CLAIM || !Number.isInteger(questionIndex) || !Number.isInteger(attempt)) return null;
  if ((questionIndex as number) < 0 || (attempt as number) < 0) return null;
  return { questionIndex: questionIndex as number, attempt: attempt as number };
}
