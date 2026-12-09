// Latency grace for answers. The Host measures every Player's round-trip time with its PING/PONG heartbeat and lets an answer
// that was tapped before the deadline still count when it reaches the Host a little late. The Player cannot choose the grace:
// it comes from the Host's own measurement, clamped to a fixed range.

export const MIN_ANSWER_GRACE_MS = 300;
export const MAX_ANSWER_GRACE_MS = 1500;
const RTT_SAMPLES_KEPT = 5;
/** A PONG slower than this is a stalled connection, not a measurement. */
const MAX_PLAUSIBLE_RTT_MS = 30_000;

/** Adds a round-trip sample (ms) for a Player; ignores impossible ones. Returns the new sample list. */
export function addRttSample(samples: readonly number[] | undefined, rttMs: number): number[] {
  if (!Number.isFinite(rttMs) || rttMs < 0 || rttMs > MAX_PLAUSIBLE_RTT_MS) return [...(samples ?? [])];
  return [...(samples ?? []), rttMs].slice(-RTT_SAMPLES_KEPT);
}

/** Grace in ms for a Player with these RTT samples: the median RTT, clamped. Unknown RTT gets the minimum. */
export function answerGraceMs(samples: readonly number[] | undefined): number {
  if (!samples || samples.length === 0) return MIN_ANSWER_GRACE_MS;
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return Math.round(Math.min(MAX_ANSWER_GRACE_MS, Math.max(MIN_ANSWER_GRACE_MS, median)));
}

/** The longest grace among connected Players who have not answered yet (0 when nobody is waiting). */
export function pendingGraceMs(runtime: {
  snapshot: { players: Array<{ id: string; token: string; connected: boolean }>; answers?: Record<string, unknown> };
  rttSamples: Map<string, number[]>;
}): number {
  let longest = 0;
  for (const player of runtime.snapshot.players) {
    if (!player.connected || runtime.snapshot.answers?.[player.token]) continue;
    longest = Math.max(longest, answerGraceMs(runtime.rttSamples.get(player.id)));
  }
  return longest;
}
