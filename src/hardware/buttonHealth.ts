/**
 * What the Host knows about each physical button: when it was last heard from and how full its cell is. A buzzer reports
 * every 30 s while it holds a player number, so one that stays silent is off, flat or out of range. Pure functions.
 */
import type { MasterEvent } from './protocol';

/** The buzzer dims its ring below this cell voltage: time to charge it. */
export const LOW_BATTERY_MV = 3600;
/** Two missed reports and some slack. */
export const SILENT_AFTER_MS = 75_000;

type Heard = { at: number; mv?: number; usb?: boolean };
/** By MAC. */
export type ButtonHealth = ReadonlyMap<string, Heard>;
export type ButtonTrouble = 'silent' | 'low';

type Report = { mac: string; battery_mv?: number; usb?: boolean; age_s?: number };

function reportsIn(event: MasterEvent): Report[] {
  switch (event.event) {
    case 'buzzers': return event.list;
    case 'heartbeat':
    case 'buzzer_seen':
    case 'joined':
    case 'press':
    case 'buzz': return [event];
    default: return [];
  }
}

/** The health after an event from the Master; the same map when the event says nothing about a button. */
export function observeButtons(health: ButtonHealth, event: MasterEvent, now: number): ButtonHealth {
  const reports = reportsIn(event);
  if (!reports.length) return health;
  const next = new Map(health);
  for (const { mac, battery_mv, usb, age_s } of reports) {
    const known = next.get(mac);
    next.set(mac, {
      at: Math.max(known?.at ?? 0, now - (age_s ?? 0) * 1000),
      mv: battery_mv ?? known?.mv,
      usb: usb ?? known?.usb,
    });
  }
  return next;
}

/**
 * What is wrong with the button, if anything. `since` is when the link to the Master came up: a button that was not heard
 * at all gets that long to report.
 */
export function buttonTrouble(health: ButtonHealth, mac: string, since: number, now: number): ButtonTrouble | null {
  const heard = health.get(mac);
  if (now - (heard?.at ?? since) > SILENT_AFTER_MS) return 'silent';
  return heard?.mv !== undefined && heard.mv < LOW_BATTERY_MV && !heard.usb ? 'low' : null;
}
