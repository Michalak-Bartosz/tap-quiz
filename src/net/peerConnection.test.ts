import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gatheringPeerConnection, routesGathered } from './peerConnection';

class FakeConnection extends EventTarget {
  iceGatheringState = 'gathering';
  descriptions: unknown[] = [];
  async setLocalDescription(description?: unknown) { this.descriptions.push(description); }
  find(type: string | null) {
    this.dispatchEvent(Object.assign(new Event('icecandidate'), { candidate: type && { candidate: `candidate:1 1 udp 1 10.0.0.1 9 typ ${type} generation 0` } }));
  }
}

const watch = (promise: Promise<void>) => {
  const state = { done: false };
  void promise.then(() => { state.done = true; });
  return state;
};
const gathering = (connection: FakeConnection) => watch(routesGathered(connection as unknown as RTCPeerConnection));

describe('routes in a description', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('waits shortly after the first public route', async () => {
    const connection = new FakeConnection();
    const state = gathering(connection);
    connection.find('host');
    await vi.advanceTimersByTimeAsync(500);
    expect(state.done).toBe(false);
    connection.find('srflx');
    await vi.advanceTimersByTimeAsync(150);
    expect(state.done).toBe(true);
  });

  it('ends with gathering, or at the limit when no STUN server answers', async () => {
    const finished = new FakeConnection();
    const first = gathering(finished);
    finished.find(null);
    const silent = gathering(new FakeConnection());
    await vi.advanceTimersByTimeAsync(0);
    expect([first.done, silent.done]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(silent.done).toBe(true);
  });

  it('holds a new description back, but not a rollback', async () => {
    vi.stubGlobal('RTCPeerConnection', FakeConnection);
    const Connection = gatheringPeerConnection()!;
    const offer = watch(new Connection().setLocalDescription());
    const rollback = watch(new Connection().setLocalDescription({ type: 'rollback' }));
    await vi.advanceTimersByTimeAsync(0);
    expect([offer.done, rollback.done]).toEqual([false, true]);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(offer.done).toBe(true);
  });
});
