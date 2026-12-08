// Minimal stand-in for PeerJS, used only when TAPQUIZ_E2E_MOCK_PEER=true.
// Every Peer "opens" immediately with no network. Peers in different tabs of the same browser
// context can also open DataConnections to each other through a BroadcastChannel, so a Host tab
// and Player tabs can play a whole round in e2e tests.
type Listener = (...args: unknown[]) => void;
type Wire =
  | { t: 'connect'; cid: string; from: string; to: string }
  | { t: 'accept'; cid: string; to: string }
  | { t: 'data'; cid: string; to: string; payload: unknown }
  | { t: 'close'; cid: string; to: string };

class MockConnection {
  open = false;
  private listeners = new Map<string, Listener[]>();
  constructor(readonly cid: string, readonly peer: string, private readonly owner: Peer) {}
  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }
  emit(event: string, ...args: unknown[]) {
    (this.listeners.get(event) ?? []).forEach((listener) => listener(...args));
  }
  send(payload: unknown) {
    if (this.open) this.owner.post({ t: 'data', cid: this.cid, to: this.peer, payload });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.owner.post({ t: 'close', cid: this.cid, to: this.peer });
    this.emit('close');
  }
}

export default class Peer {
  id: string;
  disconnected = false;
  destroyed = false;
  private listeners = new Map<string, Listener[]>();
  private channel: BroadcastChannel | null = null;
  private connections = new Map<string, MockConnection>();

  constructor(idOrOptions?: string | PeerOptions, options?: PeerOptions) {
    // Like PeerJS, accept `new Peer(id, options)` as well as `new Peer(options)`.
    void options;
    this.id = typeof idOrOptions === 'string' ? idOrOptions : crypto.randomUUID();
    ((window as unknown as { __mockPeers?: Peer[] }).__mockPeers ??= []).push(this);
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('tapquiz-mock-peer');
      this.channel.onmessage = (event: MessageEvent<Wire>) => this.receive(event.data);
    }
    setTimeout(() => this.emit('open', this.id), 0);
  }

  post(message: Wire) {
    this.channel?.postMessage(message);
  }

  private receive(message: Wire) {
    if (this.destroyed) return;
    if (message.t === 'connect' && message.to === this.id) {
      const connection = new MockConnection(message.cid, message.from, this);
      connection.open = true;
      this.connections.set(message.cid, connection);
      this.emit('connection', connection);
      this.post({ t: 'accept', cid: message.cid, to: message.from });
      connection.emit('open');
      return;
    }
    const connection = 'cid' in message ? this.connections.get(message.cid) : undefined;
    if (!connection) return;
    if (message.t === 'accept') {
      connection.open = true;
      connection.emit('open');
    } else if (message.t === 'data') {
      connection.emit('data', message.payload);
    } else if (message.t === 'close' && connection.open) {
      connection.open = false;
      connection.emit('close');
    }
  }

  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  private emit(event: string, ...args: unknown[]) {
    if (this.destroyed && event !== 'close') return;
    (this.listeners.get(event) ?? []).forEach((listener) => listener(...args));
  }

  connect(remoteId: string) {
    const connection = new MockConnection(crypto.randomUUID(), remoteId, this);
    this.connections.set(connection.cid, connection);
    this.post({ t: 'connect', cid: connection.cid, from: this.id, to: remoteId });
    return connection;
  }

  reconnect() {
    this.disconnected = false;
  }

  destroy() {
    if (this.destroyed) return;
    this.connections.forEach((connection) => connection.close());
    this.destroyed = true;
    this.channel?.close();
    this.emit('close');
  }
}

export type DataConnection = unknown;
export type PeerOptions = Record<string, unknown>;
