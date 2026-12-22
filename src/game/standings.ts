// Small readings of the ranking that make a round's result feel alive: who moved, who is close.
type Ranked = { id: string; nickname: string; score: number; rank?: number; prevRank?: number };

/** Places gained since the last question (negative: lost); 0 when unknown or unchanged. */
export function rankMovement(person: Pick<Ranked, 'rank' | 'prevRank'>): number {
  return person.rank !== undefined && person.prevRank !== undefined ? person.prevRank - person.rank : 0;
}

export type Gap =
  | { kind: 'behind'; points: number; name: string }
  | { kind: 'ahead'; points: number };

/** Points to the Player just above `selfId`, or the lead over the Player just below; null when tied or alone. */
export function gapAround(players: Ranked[], selfId: string): Gap | null {
  const self = players.find((person) => person.id === selfId);
  if (!self) return null;
  const above = players.filter((person) => person.score > self.score).sort((a, b) => a.score - b.score)[0];
  if (above) return { kind: 'behind', points: above.score - self.score, name: above.nickname };
  const below = players.filter((person) => person.id !== selfId && person.score < self.score).sort((a, b) => b.score - a.score)[0];
  return below ? { kind: 'ahead', points: self.score - below.score } : null;
}
