import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSerial, type FakeMaster } from '../../tests/e2e/helpers/serial';
import { skipMask, type MasterEvent } from './protocol';
import { createSerialLink, type SerialLink } from './serialLink';

let master: FakeMaster;
let link: SerialLink;
let events: MasterEvent[];

/** Lets the streams and the fake's replies run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const received = <Name extends MasterEvent['event']>(name: Name) =>
  events.filter((event): event is Extract<MasterEvent, { event: Name }> => event.event === name);

function newLink() {
  link = createSerialLink({ replyMs: 20 });
  events = [];
  link.onEvent((event) => events.push(event));
  return link;
}

/** A connected link with buttons 1 and 2 joined. */
async function joined() {
  await link.connect();
  link.send({ cmd: 'join', on: true });
  await settle();
  master.press(1);
  master.press(2);
  link.send({ cmd: 'join', on: false });
  await settle();
  events.length = 0;
}

beforeEach(() => {
  vi.stubGlobal('navigator', {});
  master = fakeSerial();
  newLink();
});

afterEach(async () => {
  await link.disconnect();
  vi.unstubAllGlobals();
});

describe('connecting', () => {
  it('opens the chosen port with both signals and is ready once a Master with a host mode answers', async () => {
    const statuses: string[] = [];
    link.subscribe(() => statuses.push(link.getStatus()));
    await link.connect();
    expect(statuses).toEqual(['connecting', 'ready']);
    expect(master.signals).toEqual({ dataTerminalReady: true, requestToSend: true });
  });

  it('does nothing when the user closes the picker', async () => {
    master.behaviour.cancelPicker = true;
    await link.connect();
    expect(link.getStatus()).toBe('idle');
  });

  it.each([
    ['outdated', { proto: 1 }],
    ['unresponsive', { silent: true }],
    ['busy', { busy: true }],
  ] as const)('reports %s and leaves the port free', async (status, behaviour) => {
    Object.assign(master.behaviour, behaviour);
    await link.connect();
    expect(link.getStatus()).toBe(status);
    expect(master.isOpen()).toBe(false);
  });

  it('resumes a remembered port without asking, and does nothing without one', async () => {
    await link.resume();
    expect(link.getStatus()).toBe('idle');
    await link.connect();
    await link.disconnect();
    master.behaviour.cancelPicker = true;
    await newLink().resume();
    expect(link.getStatus()).toBe('ready');
  });

  it('gives up an attempt that is disconnected half way', async () => {
    master.behaviour.silent = true;
    const connecting = link.connect();
    await settle();
    await link.disconnect();
    await connecting;
    expect(link.getStatus()).toBe('idle');
    expect(master.isOpen()).toBe(false);
  });
});

describe('a round', () => {
  it('reports two presses at once, each with its time, and skips the masked and repeated ones', async () => {
    await joined();
    link.send({ cmd: 'arm', host: 1, skip: 0 });
    await settle();
    master.press(2, 231.4);
    master.press(1, 231.9);
    master.press(2, 400);
    await settle();
    expect(received('buzz').map((event) => [event.player, event.reaction_ms])).toEqual([[2, 231.4], [1, 231.9]]);

    events.length = 0;
    link.send({ cmd: 'reset' });
    link.send({ cmd: 'arm', host: 1, skip: skipMask([2]) });
    await settle();
    master.press(2);
    master.press(1);
    await settle();
    expect(received('buzz').map((event) => event.player)).toEqual([1]);
  });

  it('starts anew when armed again, and ends when a button is lit', async () => {
    await joined();
    link.send({ cmd: 'arm', host: 1, skip: 0 });
    await settle();
    master.press(1);
    link.send({ cmd: 'arm', host: 1, skip: skipMask([1]) });
    await settle();
    master.press(1);
    master.press(2);
    await settle();
    const rounds = received('armed').map((event) => event.round);
    expect(rounds[1]).toBeGreaterThan(rounds[0]);
    expect(received('buzz').map((event) => [event.player, event.round])).toEqual([[1, rounds[0]], [2, rounds[1]]]);

    link.send({ cmd: 'lock', player: 2 });
    await settle();
    expect(received('locked')).toEqual([{ event: 'locked', player: 2 }]);
    master.press(1);
    await settle();
    expect(received('press')).toHaveLength(1);
  });

  it('reports a press before the round as a false start', async () => {
    await joined();
    master.press(1);
    await settle();
    expect(events).toEqual([{ event: 'press', player: 1, mac: 'AA:BB:CC:00:00:01' }]);
  });

  it('reads a line that arrives in pieces and survives a cut off one', async () => {
    await link.connect();
    events.length = 0;
    master.sendRaw('{"event":"pre');
    await settle();
    expect(events).toEqual([]);
    master.sendRaw('ss","player":1,"mac":"AA"}\r\n{"event":"roster","pla{"event":"press","player":2,"mac":"BB"}\n');
    await settle();
    expect(received('press').map((event) => event.player)).toEqual([1, 2]);
  });

  it('passes on the restart of the Master in the middle of a round', async () => {
    await joined();
    link.send({ cmd: 'arm', host: 1, skip: 0 });
    await settle();
    master.reboot();
    await settle();
    expect(received('ready')).toHaveLength(1);
    expect(link.getStatus()).toBe('ready');
  });
});

describe('the cable', () => {
  it('is reported as lost when pulled and reconnects when plugged back in', async () => {
    await link.connect();
    master.unplug();
    await settle();
    expect(link.getStatus()).toBe('lost');
    link.send({ cmd: 'ping' });
    master.plug();
    await settle();
    expect(link.getStatus()).toBe('ready');
    expect(master.commands.map((command) => command.cmd)).toEqual(['status', 'status']);
  });

  it('is left alone after the Host disconnects', async () => {
    await link.connect();
    await link.disconnect();
    master.unplug();
    master.plug();
    await settle();
    expect(link.getStatus()).toBe('idle');
    expect(master.isOpen()).toBe(false);
  });
});

describe('leaving', () => {
  it('resets the buttons before it lets the port go', async () => {
    await joined();
    link.send({ cmd: 'arm', host: 1, skip: 0 });
    await settle();
    await link.disconnect();
    expect(master.commands[master.commands.length - 1]).toEqual({ cmd: 'reset' });
    expect(master.isOpen()).toBe(false);
  });
});
