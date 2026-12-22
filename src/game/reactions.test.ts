import { describe, expect, it } from 'vitest';
import { admitReaction, isReactionEmoji, MAX_VISIBLE_REACTIONS, newReactionLimiter, reactionsOpen, REACTION_COOLDOWN_MS, withReaction } from './reactions';

describe('reactions', () => {
  it('only knows the allowed emoji', () => {
    expect(isReactionEmoji('🔥')).toBe(true);
    expect(isReactionEmoji('💩')).toBe(false);
    expect(isReactionEmoji(5)).toBe(false);
  });

  it('is open in the lobby and on the podium unless the Host turned it off', () => {
    expect(reactionsOpen({ phase: 'LOBBY' })).toBe(true);
    expect(reactionsOpen({ phase: 'FINAL_PODIUM', options: { reactions: true } })).toBe(true);
    expect(reactionsOpen({ phase: 'LOBBY', options: { reactions: false } })).toBe(false);
    expect(reactionsOpen({ phase: 'QUESTION_ACTIVE' })).toBe(false);
    expect(reactionsOpen({ phase: 'ROUND_SUMMARY' })).toBe(false);
  });

  it('limits one Player to one reaction per cooldown', () => {
    const limiter = newReactionLimiter();
    expect(admitReaction(limiter, 'a', 1000)).toBe(true);
    expect(admitReaction(limiter, 'a', 1000 + REACTION_COOLDOWN_MS - 1)).toBe(false);
    expect(admitReaction(limiter, 'a', 1000 + REACTION_COOLDOWN_MS)).toBe(true);
  });

  it('limits the whole Room within a short window', () => {
    const limiter = newReactionLimiter();
    const accepted = Array.from({ length: 10 }, (_, index) => admitReaction(limiter, `p${index}`, 5000)).filter(Boolean);
    expect(accepted).toHaveLength(6);
    expect(admitReaction(limiter, 'late', 6100)).toBe(true);
  });

  it('keeps only the newest visible reactions', () => {
    let shown: ReturnType<typeof withReaction> = [];
    for (let index = 0; index < MAX_VISIBLE_REACTIONS + 3; index += 1) shown = withReaction(shown, { id: String(index), nickname: 'A', emoji: '🔥', slot: 1 });
    expect(shown).toHaveLength(MAX_VISIBLE_REACTIONS);
    expect(shown[0].id).toBe('3');
  });
});
