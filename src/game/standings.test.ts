import { describe, expect, it } from 'vitest';
import { gapAround, nobodyScored, rankLabel, rankMovement } from './standings';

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
