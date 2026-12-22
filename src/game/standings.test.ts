import { describe, expect, it } from 'vitest';
import { earnsPlace, gapAround, nobodyScored, rankLabel, rankMovement, podiumOrder } from './standings';

const p = (id: string, score: number, rank?: number, prevRank?: number) => ({ id, nickname: id.toUpperCase(), score, rank, prevRank });

describe('standings readings', () => {
  it('reports places gained and lost, and nothing when unknown', () => {
    expect(rankMovement({ rank: 1, prevRank: 3 })).toBe(2);
    expect(rankMovement({ rank: 4, prevRank: 2 })).toBe(-2);
    expect(rankMovement({ rank: 2 })).toBe(0);
  });
  it('shows the gap to the Player just above', () => {
    expect(gapAround([p('a', 900), p('b', 500), p('c', 300)], 'c')).toEqual({ kind: 'behind', points: 200, name: 'B' });
  });
  it('shows the lead of the leader and nothing for a tie at the top or a lone Player', () => {
    expect(gapAround([p('a', 900), p('b', 500)], 'a')).toEqual({ kind: 'ahead', points: 400 });
    expect(gapAround([p('a', 500), p('b', 500)], 'a')).toBeNull();
    expect(gapAround([p('a', 500)], 'a')).toBeNull();
  });
});

describe('nobodyScored', () => {
  it('is true only when there are entries and none scored', () => {
    expect(nobodyScored([])).toBe(false);
    expect(nobodyScored([{ score: 0 }, { score: 0 }])).toBe(true);
    expect(nobodyScored([{ score: 0 }, { score: 1 }])).toBe(false);
  });
  it('shows a dash instead of a shared rank when nobody scored', () => {
    expect(rankLabel(1, true)).toBe('–');
    expect(rankLabel(2, false)).toBe('2');
  });
});

describe('standings with lives', () => {
  it('compares points only between Players with the same number of lives', () => {
    const lived = (id: string, score: number, lives: number) => ({ ...p(id, score), lives });
    expect(gapAround([lived('a', 0, 1), lived('b', 900, 0)], 'a')).toBeNull();
    expect(gapAround([lived('a', 100, 1), lived('b', 900, 1)], 'a')).toMatchObject({ kind: 'behind', points: 800 });
    expect(nobodyScored([{ score: 0, lives: 1 }, { score: 0, lives: 0 }])).toBe(false);
    expect(nobodyScored([{ score: 0, lives: 2 }, { score: 0, lives: 2 }])).toBe(true);
  });
  it('gives a podium place for points or for surviving', () => {
    expect([{ score: 0 }, { score: 5 }, { score: 0, lives: 1 }, { score: 0, lives: 0 }].map(earnsPlace)).toEqual([false, true, true, false]);
  });
});

describe('podiumOrder', () => {
  it.each([
    [[1, 2, 3], [2, 1, 3]],
    [[1, 2, 2], [2, 1, 2]],
    [[1, 1, 3], [3, 1, 1]],
    [[1, 1, 1], [1, 1, 1]],
    [[1, 2], [2, 1]],
    [[1, 2, 3, 3], [2, 1, 3, 3]],
  ])('puts the winners of %j in the middle', (ranks, expected) => {
    expect(podiumOrder(ranks.map((rank) => ({ rank }))).map((entry) => entry.rank)).toEqual(expected);
  });
});
