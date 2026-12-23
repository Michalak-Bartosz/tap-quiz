import type { Phase } from '../domain';

/** The emoji a Player can send; the Host ignores anything else. Kept short so the screen stays calm. */
export const REACTION_EMOJI = ['👏', '😂', '🔥', '❤️', '😮', '🎉'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

/** Reactions belong to the moments between questions, never to a question being answered. */
const REACTION_PHASES: readonly Phase[] = ['LOBBY', 'ROUND_SUMMARY', 'FINAL_PODIUM'];
/** One Player may react this often (the phone also waits this long before the next tap). */
export const REACTION_COOLDOWN_MS = 1200;
/** The Room as a whole shows at most this many reactions per window, however many Players tap. */
const ROOM_WINDOW_MS = 1000;
const ROOM_WINDOW_LIMIT = 6;
/** How many reactions float on the Host screen at once. */
export const MAX_VISIBLE_REACTIONS = 8;
export const REACTION_LIFETIME_MS = 2800;

export function isReactionEmoji(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && (REACTION_EMOJI as readonly string[]).includes(value);
}

/** True while the Room takes reactions: the Host did not turn them off and the game is waiting or over. */
export function reactionsOpen(snapshot: { phase: Phase; options?: { reactions?: boolean } }): boolean {
  return snapshot.options?.reactions !== false && REACTION_PHASES.includes(snapshot.phase);
}

export type ReactionLimiter = { lastByPlayer: Map<string, number>; recent: number[] };

export function newReactionLimiter(): ReactionLimiter {
  return { lastByPlayer: new Map(), recent: [] };
}

/** Records the reaction and returns true when it may be shown; false when the Player or the Room is going too fast. */
export function admitReaction(limiter: ReactionLimiter, playerId: string, now: number): boolean {
  const last = limiter.lastByPlayer.get(playerId);
  if (last !== undefined && now - last < REACTION_COOLDOWN_MS) return false;
  limiter.recent = limiter.recent.filter((at) => now - at < ROOM_WINDOW_MS);
  if (limiter.recent.length >= ROOM_WINDOW_LIMIT) return false;
  limiter.recent.push(now);
  limiter.lastByPlayer.set(playerId, now);
  return true;
}

export type ShownReaction = { id: string; nickname: string; emoji: ReactionEmoji; slot: number };

/** Adds one reaction to the visible ones, dropping the oldest beyond the limit. `slot` (0-99) places it across the screen. */
export function withReaction(shown: readonly ShownReaction[], next: ShownReaction): ShownReaction[] {
  return [...shown, next].slice(-MAX_VISIBLE_REACTIONS);
}
