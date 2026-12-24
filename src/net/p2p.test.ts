import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDoorRoomFor, RoomPeer } from './p2p';

const leave = vi.hoisted(() => vi.fn(async () => undefined));
/** What the fake Rooms were told to call with a message, so a test can speak as the other side. */
const heard = vi.hoisted(() => [] as ((data: unknown, from: { peerId: string }) => void)[]);
const fakeRoom = vi.hoisted(() => () => ({
  ready: Promise.resolve(),
  makeAction: (name: string) => ({
    send: async () => undefined,
    onMessage: (listener: (data: unknown, from: { peerId: string }) => void) => { if (name === 'ctl') heard.push(listener); },
  }),
  onPeerJoin: () => undefined,
  onPeerLeave: () => undefined,
  getPeers: () => ({}),
  onError: () => undefined,
  leave,
}));
vi.mock('trystero', () => ({ joinRoom: fakeRoom }));
vi.mock('@trystero-p2p/mqtt', () => ({ joinRoom: fakeRoom }));

const room = '123e4567-e89b-42d3-a456-426614174000';

describe('isDoorRoomFor', () => {
  it('accepts only a private room derived from the Room id', () => {
    expect(isDoorRoomFor(room, `${room}~0123456789abcdef`)).toBe(true);
    expect(isDoorRoomFor(room, `${room}~short`)).toBe(false);
    expect(isDoorRoomFor(room, `${room}~0123456789abcdef0`)).toBe(false);
    expect(isDoorRoomFor(room, 'other-room~0123456789abcdef')).toBe(false);
    expect(isDoorRoomFor(room, room)).toBe(false);
    expect(isDoorRoomFor(room, 42)).toBe(false);
  });
});

describe('closing the tab', () => {
  afterEach(() => { vi.unstubAllGlobals(); leave.mockClear(); });

  const hide = (page: EventTarget, persisted: boolean) => page.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }));
  const startHost = async () => {
    const page = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
    vi.stubGlobal('window', page);
    const peer = new RoomPeer(room, 'host', 'key');
    await peer.start();
    // Both signalling paths of the Host.
    await vi.waitFor(() => expect(peer['links']).toHaveLength(2));
    return { page, peer };
  };

  it('leaves at once on pagehide, as iOS Safari fires no beforeunload', async () => {
    const { page } = await startHost();
    hide(page, false);
    expect(leave).toHaveBeenCalledTimes(2);
  });

  it('stays connected for a page kept for Back and Forward, and lets go once destroyed', async () => {
    const { page, peer } = await startHost();
    hide(page, true);
    expect(leave).not.toHaveBeenCalled();
    peer.destroy();
    hide(page, false);
    expect(leave).not.toHaveBeenCalled();
  });
});

describe('looking for the Host', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); heard.length = 0; });

  const look = async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    const peer = new RoomPeer(room, 'player', 'key');
    await peer.start();
    const errors: string[] = [];
    peer.on('error', (error) => errors.push(error.type));
    peer.connect();
    return errors;
  };

  it('gives up after 20 s when nobody answers', async () => {
    const errors = await look();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(errors).toEqual(['host-not-found']);
  });

  it('waits once more for a Host that has answered but whose private room is still opening', async () => {
    const errors = await look();
    heard[0]({ c: 'host', id: 'the-host' }, { peerId: 'peer-1' });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(errors).toEqual([]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(errors).toEqual(['host-not-found']);
  });
});
