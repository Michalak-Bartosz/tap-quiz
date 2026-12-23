import { describe, expect, it } from 'vitest';
import { LOW_BATTERY_MV, SILENT_AFTER_MS, buttonTrouble, observeButtons, type ButtonHealth } from './buttonHealth';
import type { MasterEvent } from './protocol';

const none: ButtonHealth = new Map();
const beat = (mv: number, usb = false): MasterEvent => ({ event: 'heartbeat', mac: 'AA', player: 1, battery_mv: mv, usb });
const t0 = 1_000_000;

describe('buttonTrouble', () => {
  it('gives a button that was not heard yet the time of two reports', () => {
    expect(buttonTrouble(none, 'AA', t0, t0 + SILENT_AFTER_MS)).toBeNull();
    expect(buttonTrouble(none, 'AA', t0, t0 + SILENT_AFTER_MS + 1)).toBe('silent');
  });

  it('notices a button that stopped reporting and forgives it on the next press', () => {
    const heard = observeButtons(none, beat(3900), t0);
    const late = t0 + SILENT_AFTER_MS + 1;
    expect(buttonTrouble(heard, 'AA', t0, late)).toBe('silent');
    expect(buttonTrouble(observeButtons(heard, { event: 'press', player: 1, mac: 'AA' }, late), 'AA', t0, late)).toBeNull();
  });

  it('marks a low cell, but not one that is charging, and keeps the last reading through a press', () => {
    const low = observeButtons(none, beat(LOW_BATTERY_MV - 1), t0);
    expect(buttonTrouble(low, 'AA', t0, t0)).toBe('low');
    expect(buttonTrouble(observeButtons(low, { event: 'press', player: 1, mac: 'AA' }, t0), 'AA', t0, t0)).toBe('low');
    expect(buttonTrouble(observeButtons(low, beat(LOW_BATTERY_MV - 1, true), t0), 'AA', t0, t0)).toBeNull();
    expect(buttonTrouble(observeButtons(none, beat(LOW_BATTERY_MV), t0), 'AA', t0, t0)).toBeNull();
  });

  it('dates the buzzers of a list by their age, never back before what was heard since', () => {
    const list: MasterEvent = { event: 'buzzers', list: [{ mac: 'AA', battery_mv: 3900, usb: false, age_s: 200 }] };
    expect(buttonTrouble(observeButtons(none, list, t0), 'AA', t0, t0)).toBe('silent');
    expect(buttonTrouble(observeButtons(observeButtons(none, beat(3900), t0), list, t0), 'AA', t0, t0)).toBeNull();
  });

  it('keeps the same map for events that say nothing about a button', () => {
    expect(observeButtons(none, { event: 'timeout' }, t0)).toBe(none);
  });
});
