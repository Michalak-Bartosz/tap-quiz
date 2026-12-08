// Minimal in-memory stand-in for PeerJS, used only when TAPQUIZ_E2E_MOCK_PEER=true.
// It registers every Peer id in a per-page set and "opens" immediately, with no network.
type Listener = (...args: unknown[]) => void;

export default class Peer {
  id: string;
  disconnected = false;
  destroyed = false;
  private listeners = new Map<string, Listener[]>();

  constructor(id?: string) {
    this.id = id ?? crypto.randomUUID();
    ((window as unknown as { __mockPeers?: Peer[] }).__mockPeers ??= []).push(this);
    setTimeout(() => this.emit('open', this.id), 0);
  }

  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  private emit(event: string, ...args: unknown[]) {
    if (this.destroyed && event !== 'close') return;
    (this.listeners.get(event) ?? []).forEach((listener) => listener(...args));
  }

  connect() {
    const connection = { open: false, send: () => undefined, close: () => undefined, on: () => connection };
    return connection;
  }

  reconnect() {
    this.disconnected = false;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.emit('close');
  }
}

export type DataConnection = unknown;
export type PeerOptions = Record<string, unknown>;
