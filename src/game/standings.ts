// Small readings of the ranking that make a round's result feel alive: who moved, who is close.
type Ranked = { id: string; nickname: string; score: number; rank?: number; prevRank?: number; lives?: number };

/** With lives the ranking goes by lives first, so points alone say nothing about who is ahead once they differ. */
const sameLives = (entries: Array<{ lives?: number }>) => new Set(entries.map((entry) => entry.lives ?? 0)).size <= 1;

/** Places gained since the last question (negative: lost); 0 when unknown or unchanged. */
export function rankMovement(person: Pick<Ranked, 'rank' | 'prevRank'>): number {
  return person.rank !== undefined && person.prevRank !== undefined ? person.prevRank - person.rank : 0;
}

export type Gap =
  | { kind: 'behind'; points: number; name: string }
  | { kind: 'ahead'; points: number };

/** Points to the Player just above `selfId`, or the lead over the Player just below; null when tied, alone or ranked by lives. */
export function gapAround(players: Ranked[], selfId: string): Gap | null {
  const self = players.find((person) => person.id === selfId);
  if (!self || !sameLives(players)) return null;
  const above = players.filter((person) => person.score > self.score).sort((a, b) => a.score - b.score)[0];
  if (above) return { kind: 'behind', points: above.score - self.score, name: above.nickname };
  const below = players.filter((person) => person.id !== selfId && person.score < self.score).sort((a, b) => b.score - a.score)[0];
  return below ? { kind: 'ahead', points: self.score - below.score } : null;
}

/** True when there are entries and nothing tells them apart, no points and no difference in lives: a shared rank then means nothing, so no medals or rank numbers. */
export function nobodyScored(entries: Array<{ score: number; lives?: number }>): boolean {
  return entries.length > 0 && entries.every((entry) => entry.score <= 0) && sameLives(entries);
}

/** Rank to show in a list: a neutral dash when nobody has scored yet. */
export function rankLabel(rank: number, scoreless: boolean): string {
  return scoreless ? '–' : String(rank);
}

/** Whether a podium place is earned: by points, or by surviving when others lost their lives. */
export function earnsPlace(entry: { score: number; lives?: number }): boolean {
  return entry.score > 0 || (entry.lives ?? 0) > 0;
}

/** Podium places from left to right: the winners stand in the middle, the others on both sides of them. */
export function podiumOrder<T extends { rank: number }>(entries: T[]): T[] {
  const winners = entries.filter((entry) => entry.rank === 1);
  const others = entries.filter((entry) => entry.rank !== 1).sort((a, b) => a.rank - b.rank);
  const left = Math.max(1, Math.floor(others.length / 2));
  return [...others.slice(0, left), ...winners, ...others.slice(left)];
}

/** Everything the last scored question changed for a Player: its points and what the Host added or took by hand. */
export function roundTotal(person: { roundScore?: number; roundBonus?: number } | undefined): number {
  return (person?.roundScore ?? 0) + (person?.roundBonus ?? 0);
}
