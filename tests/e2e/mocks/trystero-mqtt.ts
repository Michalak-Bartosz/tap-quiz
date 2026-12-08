// The e2e transport stub only models one signalling path. The MQTT fallback is a Room that
// never becomes ready, so it never competes with the BroadcastChannel path in tests.
export function joinRoom() {
  return {
    ready: new Promise<void>(() => undefined),
    getSelf: async () => ({ peerId: 'mqtt-stub' }),
    getPeers: () => ({}),
    makeAction: () => ({ send: async () => undefined, onMessage: () => () => undefined }),
    onPeerJoin: () => () => undefined,
    onPeerLeave: () => () => undefined,
    onError: () => () => undefined,
    leave: async () => undefined,
  };
}
