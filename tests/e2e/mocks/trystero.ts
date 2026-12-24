// Minimal in-browser stand-in for Trystero, used only when TAPQUIZ_E2E_MOCK_TRANSPORT=true.
// Rooms in different tabs of the same browser context discover each other through a
// BroadcastChannel, so a Host tab and Player tabs can play a whole round in e2e tests.
type PeerContext = { peerId: string };
type Handler<T> = (data: T, context: PeerContext) => void;
type Wire =
  | { t: 'join' | 'hello' | 'leave'; room: string; from: string; to?: string }
  | { t: 'action'; room: string; from: string; to: string; name: string; data: unknown };

export function joinRoom(_config: unknown, roomId: string) {
  const selfId = crypto.randomUUID();
  const channel = new BroadcastChannel('tapquiz-mock-trystero');
  const peers = new Set<string>();
  const joinHandlers: Array<(context: PeerContext) => void> = [];
  const leaveHandlers: Array<(context: PeerContext) => void> = [];
  const actionHandlers = new Map<string, Array<Handler<unknown>>>();
  let left = false;
  const globals = window as unknown as { __tapquizMockOffline?: boolean };
  // A room opened while the tab is "offline" (a reconnect attempt during an outage) starts cut off too.
  let partitioned = globals.__tapquizMockOffline === true;

  /** What this tab sends is kept back here between `hold()` and `release()`: a slow uplink. */
  let held: Wire[] | null = null;
  const post = (message: Wire) => {
    if (left || partitioned) return;
    if (held) held.push(message);
    else channel.postMessage(message);
  };
  const addPeer = (peerId: string) => {
    if (peers.has(peerId)) return;
    peers.add(peerId);
    joinHandlers.forEach((handler) => handler({ peerId }));
  };

  channel.onmessage = (event: MessageEvent<Wire>) => {
    const message = event.data;
    if (left || partitioned || message.room !== roomId || message.from === selfId) return;
    if (message.t === 'join') {
      addPeer(message.from);
      post({ t: 'hello', room: roomId, from: selfId, to: message.from });
    } else if (message.t === 'hello') {
      if (message.to === selfId) addPeer(message.from);
    } else if (message.t === 'leave') {
      if (peers.delete(message.from)) leaveHandlers.forEach((handler) => handler({ peerId: message.from }));
    } else if (message.t === 'action' && message.to === selfId) {
      (actionHandlers.get(message.name) ?? []).forEach((handler) => handler(message.data, { peerId: message.from }));
    }
  };
  post({ t: 'join', room: roomId, from: selfId });
  // A closed or reloaded tab drops its peer connections, as a real WebRTC peer would.
  window.addEventListener('pagehide', () => post({ t: 'leave', room: roomId, from: selfId }));

  // Tests can cut and restore this tab's network: `drop()` loses every peer (as a dead Wi-Fi would), `restore()` rediscovers them.
  const net = ((window as unknown as { __tapquizMockNet?: Array<{ drop: () => void; restore: () => void }> }).__tapquizMockNet ??= []);
  const control = {
    hold: () => { held ??= []; },
    release: () => {
      const waiting = held ?? [];
      held = null;
      waiting.forEach(post);
    },
    drop: () => {
      globals.__tapquizMockOffline = true;
      if (partitioned || left) return;
      partitioned = true;
      const lost = [...peers];
      peers.clear();
      lost.forEach((peerId) => leaveHandlers.forEach((handler) => handler({ peerId })));
    },
    // A silent failure: nothing is delivered either way, but no peer is reported lost (a dead data channel that still looks open).
    blackhole: () => { globals.__tapquizMockOffline = true; partitioned = true; },
    restore: () => {
      globals.__tapquizMockOffline = false;
      if (!partitioned || left) return;
      partitioned = false;
      post({ t: 'join', room: roomId, from: selfId });
    },
  };
  net.push(control);

  return {
    ready: Promise.resolve(),
    getSelf: async () => ({ peerId: selfId }),
    getPeers: () => Object.fromEntries([...peers].map((id) => [id, {}])),
    makeAction: (name: string) => ({
      send: async (data: unknown, options: { target: string }) => {
        post({ t: 'action', room: roomId, from: selfId, to: options.target, name, data: JSON.parse(JSON.stringify(data)) });
      },
      onMessage: (handler: Handler<unknown>) => {
        actionHandlers.set(name, [...(actionHandlers.get(name) ?? []), handler]);
        return () => undefined;
      },
    }),
    onPeerJoin: (handler: (context: PeerContext) => void) => { joinHandlers.push(handler); return () => undefined; },
    onPeerLeave: (handler: (context: PeerContext) => void) => { leaveHandlers.push(handler); return () => undefined; },
    onError: () => () => undefined,
    leave: async () => {
      if (left) return;
      post({ t: 'leave', room: roomId, from: selfId });
      left = true;
      channel.close();
    },
  };
}

export type TurnServerConfig = unknown;
export type Room = unknown;
