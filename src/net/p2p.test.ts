import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDoorRoomFor, RoomPeer } from './p2p';

const leave = vi.hoisted(() => vi.fn(async () => undefined));
const fakeRoom = vi.hoisted(() => () => ({
  ready: Promise.resolve(),
  makeAction: () => ({ send: async () => undefined, onMessage: () => undefined }),
  onPeerJoin: () => undefined,
  onPeerLeave: () => undefined,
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
