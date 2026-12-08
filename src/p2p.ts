import { joinRoom, type Room, type TurnServerConfig } from 'trystero';

// Thin peer layer over Trystero. Signalling goes through public Nostr relays (the Room
// password is the Room key, so relays only see opaque encrypted blobs) and data flows over
// WebRTC data channels. The Host is the only peer Players talk to; Players ignore each other.

export const TRYSTERO_APP_ID = 'tapquiz-v1';
export const HOST_DISCOVERY_TIMEOUT_MS = Number(import.meta.env.VITE_HOST_DISCOVERY_TIMEOUT_MS) || 20_000;
export const SIGNALING_TIMEOUT_MS = 12_000;

type Control = { c: 'host' | 'player' | 'bye' };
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

export function turnServers(env: Record<string, string | undefined> = import.meta.env): TurnServerConfig[] {
  const urls = (env.VITE_TURN_URLS ?? '').split(',').map((url) => url.trim()).filter(Boolean);
  if (!urls.length || !env.VITE_TURN_USERNAME || !env.VITE_TURN_CREDENTIAL) return [];
  return [{ urls, username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }];
}

export class RoomPeer extends Emitter<{ close: []; error: [PeerError]; connection: [RoomConnection] }> {
  id = '';
  destroyed = false;
  private room: Room | null = null;
  private sendMsg: ((data: never, options: { target: string }) => Promise<void>) | null = null;
  private sendControl: ((data: never, options: { target: string }) => Promise<void>) | null = null;
  private readonly connections = new Map<string, RoomConnection>();
  private hostConnection: RoomConnection | null = null;
  private hostPeerId: string | null = null;
  private discoveryTimer: number | undefined;
  private connectFailure: { turnConfigured: boolean } | null = null;
  private relayFailures = 0;

  constructor(private readonly roomId: string, private readonly role: Role, private readonly password: string) {
    super();
  }

  /** Joins the signalling room; resolves once the peer id is known. */
  async start(): Promise<void> {
    const room = joinRoom({
      appId: TRYSTERO_APP_ID,
      maxReceiveBytes: 1_048_576,
      ...(this.password ? { password: this.password } : {}),
      turnConfig: turnServers(),
    }, this.roomId);
    this.room = room;
    const msg = room.makeAction('msg');
    const control = room.makeAction<Control>('ctl');
    this.sendMsg = msg.send as never;
    this.sendControl = control.send as never;

    control.onMessage((data, { peerId }) => this.onControl(peerId, data));
    msg.onMessage((data, { peerId }) => {
      const connection = this.role === 'host' ? this.connections.get(peerId) : this.hostConnection;
      if (connection && connection.peer === peerId) connection.receive(data);
    });
    room.onPeerJoin(({ peerId }) => {
      void this.sendControl?.({ c: this.role } as never, { target: peerId }).catch(() => undefined);
    });
    room.onPeerLeave(({ peerId }) => {
      const connection = this.role === 'host' ? this.connections.get(peerId) : this.hostConnection;
      if (this.role === 'host') this.connections.delete(peerId);
      else if (peerId === this.hostPeerId) this.hostPeerId = null;
      if (connection?.peer === peerId) connection.markClosed();
    });
    room.onError((error) => {
      // Per-peer or per-relay failures are routine on public relays. Remember them so the
      // discovery timeout can report the real cause instead of "Room not found".
      if (error.code === 'peer-connect-failed') this.connectFailure = { turnConfigured: error.turnConfigured };
      if (error.code === 'relay-failed') this.relayFailures += 1;
      console.warn(`Trystero ${error.code}: ${error.message}`);
    });
    await room.ready;
    this.id = (await room.getSelf()).peerId;
    if (this.destroyed) await room.leave();
  }

  private onControl(peerId: string, data: Control): void {
    if (!data || typeof data !== 'object') return;
    if (this.role === 'host' && data.c === 'player') {
      if (this.connections.get(peerId)?.open) return;
      const connection = new RoomConnection(peerId, this);
      this.connections.set(peerId, connection);
      this.emit('connection', connection);
      connection.markOpen();
    } else if (this.role === 'player' && data.c === 'host') {
      this.hostPeerId ??= peerId;
      this.bindHost();
    } else if (data.c === 'bye') {
      const connection = this.role === 'host' ? this.connections.get(peerId) : this.hostConnection;
      if (connection?.peer === peerId) connection.markClosed();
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
          : this.relayFailures > 0 && Object.keys(this.room?.getPeers() ?? {}).length === 0
            ? 'host-not-found-relays'
            : 'host-not-found';
        this.emit('error', peerError(type, 'No Host answered in this Room.'));
      }
    }, HOST_DISCOVERY_TIMEOUT_MS);
    this.bindHost();
    // A Host that joined before us already announced itself to every peer in the Room;
    // ask again so a late joiner always gets an answer.
    for (const peerId of Object.keys(this.room?.getPeers() ?? {})) {
      void this.sendControl?.({ c: 'player' } as never, { target: peerId }).catch(() => undefined);
    }
    return connection;
  }

  private bindHost(): void {
    const connection = this.hostConnection;
    if (!connection || connection.open || !this.hostPeerId || this.destroyed) return;
    connection.peer = this.hostPeerId;
    window.clearTimeout(this.discoveryTimer);
    // Deferred so the caller can attach listeners to the returned connection first.
    window.setTimeout(() => connection.markOpen(), 0);
  }

  sendTo(peerId: string, envelope: unknown): void {
    void this.sendMsg?.(envelope as never, { target: peerId }).catch(() => undefined);
  }

  sendBye(peerId: string): void {
    void this.sendControl?.({ c: 'bye' } as never, { target: peerId }).catch(() => undefined);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.clearTimeout(this.discoveryTimer);
    for (const connection of this.connections.values()) connection.markClosed();
    this.hostConnection?.markClosed();
    // Give the "bye" control messages a moment to flush before tearing down the Room.
    window.setTimeout(() => void this.room?.leave().catch(() => undefined), 150);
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
