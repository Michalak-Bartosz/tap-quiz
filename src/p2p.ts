import { joinRoom as joinNostrRoom, type Room, type TurnServerConfig } from 'trystero';
import { joinRoom as joinMqttRoom } from '@trystero-p2p/mqtt';

// Thin peer layer over Trystero. Signalling goes through public Nostr relays (the Room
// password is the Room key, so relays only see opaque encrypted blobs) and data flows over
// WebRTC data channels. The Host is the only peer Players talk to; Players ignore each other.
//
// MQTT is a fallback signalling path for Nostr relay outages. The Host listens on both so it
// is always reachable. A Player starts on Nostr only and opens MQTT too if no Host has shown
// up within MQTT_FALLBACK_DELAY_MS (or Nostr fails outright), so healthy sessions use one path.

export const TRYSTERO_APP_ID = 'tapquiz-v1';
export const HOST_DISCOVERY_TIMEOUT_MS = Number(import.meta.env.VITE_HOST_DISCOVERY_TIMEOUT_MS) || 20_000;
export const SIGNALING_TIMEOUT_MS = 12_000;
export const MQTT_FALLBACK_DELAY_MS = Number(import.meta.env.VITE_MQTT_FALLBACK_DELAY_MS) || 5_000;

type SignalingKind = 'nostr' | 'mqtt';
type Action = (data: never, options: { target: string }) => Promise<void>;
/** One signalling path (a Trystero Room on one strategy) and its actions. */
type Link = { kind: SignalingKind; room: Room; sendMsg: Action; sendControl: Action };

type Control = { c: 'host' | 'player' | 'bye'; id: string };
type Role = 'host' | 'player';

export type PeerError = Error & { type: string };

function peerError(type: string, message: string): PeerError {
  return Object.assign(new Error(message), { type });
}

class Emitter<Events extends Record<string, unknown[]>> {
  private listeners = new Map<keyof Events, Array<(...args: never[]) => void>>();
  on<E extends keyof Events>(event: E, listener: (...args: Events[E]) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener as unknown as (...args: never[]) => void]);
    return this;
  }
  protected emit<E extends keyof Events>(event: E, ...args: Events[E]): void {
    for (const listener of this.listeners.get(event) ?? []) (listener as unknown as (...a: Events[E]) => void)(...args);
  }
}

/** A logical channel to one remote peer (the Host for Players, one Player for the Host). */
export class RoomConnection extends Emitter<{ open: []; close: []; data: [unknown] }> {
  open = false;
  constructor(public peer: string, private readonly transport: Pick<RoomPeer, 'sendTo' | 'sendBye'>) {
    super();
  }
  send(envelope: unknown): void {
    if (this.open) this.transport.sendTo(this.peer, envelope);
  }
  close(): void {
    if (!this.open) return;
    this.transport.sendBye(this.peer);
    this.markClosed();
  }
  markOpen(): void {
    if (this.open) return;
    this.open = true;
    this.emit('open');
  }
  markClosed(): void {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }
  receive(data: unknown): void {
    if (this.open) this.emit('data', data);
  }
}

/** Comma-separated URL list from an env variable; empty means "use the library defaults". */
export function signalingUrls(value: string | undefined): string[] | undefined {
  const urls = (value ?? '').split(',').map((url) => url.trim()).filter(Boolean);
  return urls.length ? urls : undefined;
}

export function turnServers(env: Record<string, string | undefined> = import.meta.env): TurnServerConfig[] {
  const urls = (env.VITE_TURN_URLS ?? '').split(',').map((url) => url.trim()).filter(Boolean);
  if (!urls.length || !env.VITE_TURN_USERNAME || !env.VITE_TURN_CREDENTIAL) return [];
  return [{ urls, username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }];
}

/** A remote app instance, reachable through one or more signalling paths (each path has its own Trystero peer id). */
type Remote = { id: string; routes: Map<Link, string>; preferred: Link };

export class RoomPeer extends Emitter<{ close: []; error: [PeerError]; connection: [RoomConnection] }> {
  /**
   * Our app-level id. Trystero gives a peer a different id on each signalling path (Nostr, MQTT), so message
   * binding and routing use this id, which the other side learns from the first control message.
   */
  readonly id = crypto.randomUUID();
  destroyed = false;
  private readonly links: Link[] = [];
  private readonly remotes = new Map<string, Remote>();
  /** (path, Trystero peer id) -> remote app id, filled from control messages. */
  private readonly remoteByRoute = new Map<Link, Map<string, string>>();
  private readonly connections = new Map<string, RoomConnection>();
  private hostConnection: RoomConnection | null = null;
  private hostId: string | null = null;
  private discoveryTimer: number | undefined;
  private connectFailure: { turnConfigured: boolean } | null = null;
  private relayFailures = 0;

  constructor(private readonly roomId: string, private readonly role: Role, private readonly password: string) {
    super();
  }

  /** Joins the signalling room(s); resolves once at least one path is ready. */
  async start(): Promise<void> {
    const first = this.openLink('nostr');
    // The Host is always reachable on both paths; a Player opens MQTT only when needed.
    const second = this.role === 'host' ? this.openLink('mqtt') : this.fallbackLink(first);
    await new Promise<void>((resolve, reject) => {
      let pending = 2;
      let lastError: unknown;
      const finished = () => { if (--pending === 0) reject(lastError ?? peerError('network', 'No signalling path available.')); };
      for (const attempt of [first, second]) {
        attempt.then((link) => (link ? resolve() : finished()), (error) => { lastError = error; finished(); });
      }
    });
  }

  /** Opens MQTT after a delay, or at once when the first path failed. Resolves null if unused. */
  private fallbackLink(first: Promise<Link>): Promise<Link | null> {
    return new Promise((resolve, reject) => {
      const open = () => {
        window.clearTimeout(timer);
        if (this.destroyed || this.links.some((link) => link.kind === 'mqtt')) return resolve(null);
        this.openLink('mqtt').then(resolve, reject);
      };
      const timer = window.setTimeout(() => {
        if (!this.hostId) open(); else resolve(null);
      }, MQTT_FALLBACK_DELAY_MS);
      first.then(() => undefined, open);
    });
  }

  private async openLink(kind: SignalingKind): Promise<Link> {
    const join = kind === 'mqtt' ? joinMqttRoom : joinNostrRoom;
    // Self-hosted relays/brokers (and the load-test relay) replace the public defaults.
    const urls = signalingUrls(kind === 'mqtt' ? import.meta.env.VITE_MQTT_BROKER_URLS : import.meta.env.VITE_NOSTR_RELAY_URLS);
    const room = join({
      appId: TRYSTERO_APP_ID,
      maxReceiveBytes: 1_048_576,
      ...(urls ? { relayConfig: { urls } } : {}),
      ...(this.password ? { password: this.password } : {}),
      turnConfig: turnServers(),
    }, this.roomId);
    const msg = room.makeAction('msg');
    const control = room.makeAction<Control>('ctl');
    const link: Link = { kind, room, sendMsg: msg.send as never, sendControl: control.send as never };
    this.links.push(link);
    this.remoteByRoute.set(link, new Map());

    control.onMessage((data, { peerId }) => this.onControl(link, peerId, data));
    msg.onMessage((data, { peerId }) => {
      const remoteId = this.remoteByRoute.get(link)?.get(peerId);
      const connection = remoteId === undefined ? undefined : this.role === 'host' ? this.connections.get(remoteId) : this.hostConnection;
      if (connection && connection.peer === remoteId) connection.receive(data);
    });
    room.onPeerJoin(({ peerId }) => {
      void link.sendControl({ c: this.role, id: this.id } as never, { target: peerId }).catch(() => undefined);
    });
    room.onPeerLeave(({ peerId }) => this.onRouteLost(link, peerId));
    room.onError((error) => {
      // Per-peer or per-relay failures are routine on public relays. Remember them so the
      // discovery timeout can report the real cause instead of "Room not found".
      if (error.code === 'peer-connect-failed') this.connectFailure = { turnConfigured: error.turnConfigured };
      if (error.code === 'relay-failed') this.relayFailures += 1;
      console.warn(`Trystero ${kind} ${error.code}: ${error.message}`);
    });
    await room.ready;
    if (this.destroyed) await room.leave();
    return link;
  }

  private allPeers(): string[] {
    return this.links.flatMap((link) => Object.keys(link.room.getPeers()));
  }

  /** One signalling path to a remote went away; the remote is gone only when no path is left. */
  private onRouteLost(link: Link, peerId: string): void {
    const remoteId = this.remoteByRoute.get(link)?.get(peerId);
    this.remoteByRoute.get(link)?.delete(peerId);
    if (remoteId === undefined) return;
    const remote = this.remotes.get(remoteId);
    if (!remote) return;
    remote.routes.delete(link);
    if (remote.routes.size > 0) {
      if (remote.preferred === link) remote.preferred = remote.routes.keys().next().value!;
      return;
    }
    this.remotes.delete(remoteId);
    const connection = this.role === 'host' ? this.connections.get(remoteId) : this.hostConnection;
    if (this.role === 'host') this.connections.delete(remoteId);
    else if (remoteId === this.hostId) this.hostId = null;
    if (connection?.peer === remoteId) connection.markClosed();
  }

  private onControl(link: Link, peerId: string, data: Control): void {
    if (!data || typeof data !== 'object' || typeof data.id !== 'string' || !data.id || data.id === this.id) return;
    const remoteId = data.id;
    const known = this.remoteByRoute.get(link)?.get(peerId);
    if (known !== undefined && known !== remoteId) return; // a Trystero peer cannot change identity
    if (data.c !== 'bye') {
      this.remoteByRoute.get(link)?.set(peerId, remoteId);
      const remote = this.remotes.get(remoteId);
      if (remote) {
        if (!remote.routes.has(link)) remote.routes.set(link, peerId);
        remote.preferred = link;
      } else {
        this.remotes.set(remoteId, { id: remoteId, routes: new Map([[link, peerId]]), preferred: link });
      }
    }
    if (this.role === 'host' && data.c === 'player') {
      if (this.connections.get(remoteId)?.open) return;
      const connection = new RoomConnection(remoteId, this);
      this.connections.set(remoteId, connection);
      this.emit('connection', connection);
      connection.markOpen();
    } else if (this.role === 'player' && data.c === 'host') {
      this.hostId ??= remoteId;
      this.bindHost();
    } else if (data.c === 'bye') {
      const connection = this.role === 'host' ? this.connections.get(remoteId) : this.hostConnection;
      if (connection?.peer === remoteId) connection.markClosed();
    }
  }

  /** Player side: a connection that opens as soon as a Host answers in the Room. */
  connect(): RoomConnection {
    const connection = new RoomConnection('', this);
    this.hostConnection = connection;
    this.discoveryTimer = window.setTimeout(() => {
      if (!connection.open && !this.destroyed) {
        // A peer was found but no data channel opened: a NAT/firewall problem (needs TURN).
        // Otherwise either the relays were unreachable or the Host is not in the Room.
        const type = this.connectFailure
          ? (this.connectFailure.turnConfigured ? 'peer-connect' : 'peer-connect-no-turn')
          : this.relayFailures > 0 && this.allPeers().length === 0
            ? 'host-not-found-relays'
            : 'host-not-found';
        this.emit('error', peerError(type, 'No Host answered in this Room.'));
      }
    }, HOST_DISCOVERY_TIMEOUT_MS);
    this.bindHost();
    // A Host that joined before us already announced itself to every peer in the Room;
    // ask again so a late joiner always gets an answer.
    for (const link of this.links) {
      for (const peerId of Object.keys(link.room.getPeers())) {
        void link.sendControl({ c: 'player', id: this.id } as never, { target: peerId }).catch(() => undefined);
      }
    }
    return connection;
  }

  private bindHost(): void {
    const connection = this.hostConnection;
    if (!connection || connection.open || !this.hostId || this.destroyed) return;
    connection.peer = this.hostId;
    window.clearTimeout(this.discoveryTimer);
    // Deferred so the caller can attach listeners to the returned connection first.
    window.setTimeout(() => connection.markOpen(), 0);
  }

  sendTo(remoteId: string, envelope: unknown): void {
    const remote = this.remotes.get(remoteId);
    const link = remote?.routes.has(remote.preferred) ? remote.preferred : remote?.routes.keys().next().value;
    const peerId = remote && link ? remote.routes.get(link) : undefined;
    if (link && peerId) void link.sendMsg(envelope as never, { target: peerId }).catch(() => undefined);
  }

  sendBye(remoteId: string): void {
    const remote = this.remotes.get(remoteId);
    if (!remote) return;
    for (const [link, peerId] of remote.routes) {
      void link.sendControl({ c: 'bye', id: this.id } as never, { target: peerId }).catch(() => undefined);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.clearTimeout(this.discoveryTimer);
    for (const connection of this.connections.values()) connection.markClosed();
    this.hostConnection?.markClosed();
    // Give the "bye" control messages a moment to flush before tearing down the Room.
    window.setTimeout(() => { for (const link of this.links) void link.room.leave().catch(() => undefined); }, 150);
    this.emit('close');
  }
}

async function startPeer(peer: RoomPeer): Promise<RoomPeer> {
  let timer: number | undefined;
  try {
    await Promise.race([
      peer.start(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(
          () => reject(peerError('network', 'Timed out while opening the signalling connection.')),
          SIGNALING_TIMEOUT_MS,
        );
      }),
    ]);
    return peer;
  } catch (error) {
    peer.destroy();
    throw error instanceof Error && 'type' in error ? error : peerError('network', String(error));
  } finally {
    window.clearTimeout(timer);
  }
}

export function createHostPeerReady(roomId: string, roomKey: string): Promise<RoomPeer> {
  return startPeer(new RoomPeer(roomId, 'host', roomKey));
}

export function createPlayerPeerReady(roomId: string, roomKey: string): Promise<RoomPeer> {
  return startPeer(new RoomPeer(roomId, 'player', roomKey));
}
