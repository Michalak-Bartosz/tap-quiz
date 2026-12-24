/** A small seeded generator (mulberry32): the same seed always gives the same rules, quiz and decisions. */
export function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const chance = (share: number) => next() < share;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)];
  /** One of `entries` with the odds of its weight. */
  const weighted = <T>(entries: ReadonlyArray<readonly [number, T]>): T => {
    let left = next() * entries.reduce((sum, [weight]) => sum + weight, 0);
    for (const [weight, value] of entries) if ((left -= weight) < 0) return value;
    return entries[entries.length - 1][1];
  };
  return { next, int, chance, pick, weighted };
}

export type Random = ReturnType<typeof random>;
