/**
 * The USB protocol of the BuzzerButtons Master: one JSON object per line, `cmd` from the Host, `event` from the Master.
 * The firmware lives in the buzzer-buttons repository; `proto` 2 is the first version with a host mode, where the Master only
 * reports presses and the Host settles the round.
 */
import { z } from '../quiz/zod';

export const HOST_PROTOCOL = 2;
export const BAUD_RATE = 115_200;
/** The Master stores names in 12 bytes. */
const NAME_BYTES = 12;

export type MasterCommand =
  | { cmd: 'status' | 'ping' | 'roster' | 'list' | 'reset' | 'clear_roster' }
  /**
   * `host: 1` reports every press and keeps the round open, with no time limit of the Master's own; `skip` is a mask of the
   * players who may not press (see `skipMask`). Sent during such a round, it starts the round anew.
   */
  | { cmd: 'arm'; host: 1; skip: number }
  /** Ends the round and lights the winner's button; player 0 means nobody. */
  | { cmd: 'lock'; player: number }
  | { cmd: 'unassign'; player: number }
  | { cmd: 'join'; on: boolean }
  | { cmd: 'timer'; seconds: number }
  | { cmd: 'assign'; mac: string; player: number; name: string }
  | { cmd: 'set_name'; player: number; name: string }
  | { cmd: 'identify'; mac: string };

/** The Master reads commands by searching the text, so the line must have no space after a colon: `JSON.stringify` has none. */
export function encodeCommand(command: MasterCommand): string {
  return `${JSON.stringify(command)}\n`;
}

/** Player numbers as the bit mask of `arm`: bit 0 is player 1. */
export function skipMask(players: readonly number[]): number {
  return players.reduce((mask, player) => mask | (1 << (player - 1)), 0);
}

/** A name as the Master can keep it: no quotes, backslashes or control characters, cut at a whole letter to 12 bytes. */
export function deviceName(name: string): string {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  // Composed first, so a letter is not cut from its accent.
  for (const letter of name.normalize('NFC').replace(/["\\\p{Cc}]/gu, '').trim()) {
    bytes += encoder.encode(letter).length;
    if (bytes > NAME_BYTES) break;
    result += letter;
  }
  return result.trim();
}

const player = z.number();
const mac = z.string();
const seenBuzzer = { mac, player: z.optional(z.number()), battery_mv: z.optional(z.number()) };

const eventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('ready'), proto: z.optional(z.number()), players: z.optional(z.number()), battery_mv: z.optional(z.number()) }),
  z.object({ event: z.literal('master'), proto: z.optional(z.number()), players: z.number(), online: z.number(), battery_mv: z.number(), join: z.boolean() }),
  z.object({ event: z.literal('pong'), armed: z.boolean(), players: z.number() }),
  z.object({ event: z.literal('buzzer_seen'), mac }),
  z.object({ event: z.literal('heartbeat'), ...seenBuzzer }),
  z.object({ event: z.literal('buzzers'), list: z.array(z.object(seenBuzzer)) }),
  z.object({ event: z.literal('roster'), players: z.array(z.object({ player, mac, name: z.string() })) }),
  z.object({ event: z.literal('roster_cleared') }),
  z.object({ event: z.literal('join'), on: z.boolean() }),
  z.object({ event: z.literal('joined'), player, mac }),
  z.object({ event: z.literal('assigned'), player, mac, name: z.string() }),
  z.object({ event: z.literal('unassigned'), player }),
  z.object({ event: z.literal('player_updated'), player, name: z.string() }),
  /** `host` is missing when the round was started on the Master itself. `round` tells a late `buzz` from the current one. */
  z.object({ event: z.literal('armed'), round: z.number(), host: z.optional(z.boolean()), skip: z.optional(z.number()) }),
  /** A press in an armed host-mode round. `reaction_ms` counts from the moment the Master armed. */
  z.object({ event: z.literal('buzz'), round: z.number(), player, mac, reaction_ms: z.number(), synced: z.boolean() }),
  /** A press outside a round (a false start). */
  z.object({ event: z.literal('press'), player, mac }),
  z.object({ event: z.literal('locked'), player }),
  /** A round started on the Master itself, without the Host. */
  z.object({ event: z.literal('result'), winner: player }),
  z.object({ event: z.literal('timeout') }),
  z.object({ event: z.literal('reset') }),
  z.object({ event: z.literal('error'), msg: z.string() }),
  z.object({ event: z.literal('master_sleep') }),
]);

export type MasterEvent = z.output<typeof eventSchema>;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * One line from the port, or null when it is not an event the Host uses (noise, a text reply, an unknown or malformed event).
 * A line cut off in transit loses its newline and runs into the next one, so the last event in the line is still read.
 */
export function parseEvent(line: string): MasterEvent | null {
  const value = parseJson(line) ?? parseJson(line.slice(line.lastIndexOf('{"event":')));
  const result = eventSchema.safeParse(value);
  return result.success ? result.data : null;
}
