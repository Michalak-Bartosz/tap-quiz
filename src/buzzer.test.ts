import { describe, expect, it } from 'vitest';
import { addClaim, BUZZ_COLLECT_WINDOW_MS, halfRttMs, openBuzzRound, parseBuzzClaim, pickWinner, settleAt, type BuzzClaim } from './buzzer';

const claim = (playerId: string, receivedAt: number, extra: Partial<BuzzClaim> = {}): BuzzClaim =>
  ({ playerId, attempt: 1, receivedAt, travelMs: 0, score: 0, ...extra });
const roundWith = (...claims: BuzzClaim[]) => {
  let round = openBuzzRound(1);
  for (const entry of claims) {
    const result = addClaim(round, entry);
    if ('round' in result) round = result.round;
  }
  return round;
};

describe('halfRttMs', () => {
  it('is half the median round trip, zero when unknown, and capped', () => {
    expect(halfRttMs(undefined)).toBe(0);
    expect(halfRttMs([])).toBe(0);
    expect(halfRttMs([40, 100, 60])).toBe(30);
    expect(halfRttMs([20_000, 25_000, 30_000])).toBe(750);
  });
});

describe('addClaim', () => {
  it('refuses a stale attempt, a blocked Player and a second claim of the same Player', () => {
    const round = openBuzzRound(2, ['bob']);
    expect(addClaim(round, claim('ann', 100, { attempt: 1 }))).toEqual({ refused: 'stale-attempt' });
    expect(addClaim(round, claim('bob', 100, { attempt: 2 }))).toEqual({ refused: 'blocked' });
    const first = addClaim(round, claim('ann', 100, { attempt: 2 })) as { round: ReturnType<typeof openBuzzRound> };
    expect(addClaim(first.round, claim('ann', 120, { attempt: 2 }))).toEqual({ refused: 'duplicate' });
  });
});

describe('pickWinner', () => {
  it('is null without claims', () => {
    expect(pickWinner(openBuzzRound(1))).toBeNull();
    expect(settleAt(openBuzzRound(1))).toBeNull();
  });

  it('picks the earliest claim', () => {
    expect(pickWinner(roundWith(claim('ann', 1100), claim('bob', 1000), claim('cy', 1200)))?.playerId).toBe('bob');
  });

  it('corrects for travel time: a slower link that tapped first wins', () => {
    // ann tapped at 1000 - 150 = 850, bob at 1000 - 10 = 990, though both arrived at 1000 (ann a little later, 1010)
    const round = roundWith(claim('bob', 1000, { travelMs: 10 }), claim('ann', 1010, { travelMs: 160 }));
    expect(pickWinner(round)?.playerId).toBe('ann');
  });

  it('settles claims within the tie window by the lower score, then by chance', () => {
    const behind = roundWith(claim('lead', 1000, { score: 900 }), claim('trail', 1020, { score: 100 }));
    expect(pickWinner(behind)?.playerId).toBe('trail');
    const outside = roundWith(claim('lead', 1000, { score: 900 }), claim('trail', 1030, { score: 100 }));
    expect(pickWinner(outside)?.playerId).toBe('lead');
    const even = roundWith(claim('ann', 1000), claim('bob', 1010));
    expect(pickWinner(even, () => 0)?.playerId).toBe('ann');
    expect(pickWinner(even, () => 0.99)?.playerId).toBe('bob');
  });

  it('waits a short window after the first claim for slower ones', () => {
    expect(settleAt(roundWith(claim('ann', 1100), claim('bob', 1000)))).toBe(1000 + BUZZ_COLLECT_WINDOW_MS);
  });
});

describe('parseBuzzClaim', () => {
  it('accepts a claim for a question and attempt and rejects anything else', () => {
    expect(parseBuzzClaim({ type: 'BUZZ_CLAIM', questionIndex: 3, attempt: 0 })).toEqual({ questionIndex: 3, attempt: 0 });
    expect(parseBuzzClaim({ type: 'BUZZ_CLAIM', questionIndex: '3', attempt: 0 })).toBeNull();
    expect(parseBuzzClaim({ type: 'BUZZ_CLAIM', questionIndex: -1, attempt: 0 })).toBeNull();
    expect(parseBuzzClaim({ type: 'SUBMIT_ANSWER', questionIndex: 1, attempt: 0 })).toBeNull();
  });
});
