/**
 * The connection to the Master over Web Serial: opens a port, checks that a Master with a host mode answers, turns the byte
 * stream into events, and reconnects when the cable comes back. It knows nothing about the game.
 */
import { BAUD_RATE, HOST_PROTOCOL, encodeCommand, parseEvent, type MasterCommand, type MasterEvent } from './protocol';

/** The part of Web Serial used here (the DOM types do not include it). */
type Port = {
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  open: (options: { baudRate: number; bufferSize?: number }) => Promise<void>;
  setSignals: (signals: { dataTerminalReady: boolean; requestToSend: boolean }) => Promise<void>;
  close: () => Promise<void>;
};
type Serial = EventTarget & { requestPort: () => Promise<Port>; getPorts: () => Promise<Port[]> };

export type LinkStatus =
  | 'idle'
  | 'connecting'
  | 'ready'
  /** The Master answers, but its firmware has no host mode. */
  | 'outdated'
  /** The port opened and nothing answered: not a Master, or it is stuck. */
  | 'unresponsive'
  /** The port cannot be opened, usually because another program holds it. */
  | 'busy'
  /** A working link broke (cable pulled, Master switched off); it comes back by itself when the device does. */
  | 'lost';

/** A line longer than any event: garbage without a newline must not pile up. */
const MAX_LINE = 16_384;
const HANDSHAKE_ATTEMPTS = 3;
/** How long disconnecting waits for the last command to leave. */
const FAREWELL_MS = 200;

function webSerial(): Serial | undefined {
  return (globalThis.navigator as (Navigator & { serial?: Serial }) | undefined)?.serial;
}

type Session = {
  port: Port;
  reader?: ReadableStreamDefaultReader<Uint8Array>;
  writer?: WritableStreamDefaultWriter<Uint8Array>;
  reading?: Promise<void>;
  /** Set while the handshake waits for the Master to name its protocol. */
  greet?: (proto: number) => void;
  closed: boolean;
};

export type SerialLink = ReturnType<typeof createSerialLink>;

export function createSerialLink({ replyMs = 1000 }: { replyMs?: number } = {}) {
  let status: LinkStatus = 'idle';
  let session: Session | null = null;
  /** Each connect or disconnect makes older attempts give up. */
  let generation = 0;
  let watching = false;
  const statusListeners = new Set<() => void>();
  const eventListeners = new Set<(event: MasterEvent) => void>();

  function setStatus(next: LinkStatus) {
    if (next === status) return;
    status = next;
    for (const listener of [...statusListeners]) listener();
  }

  async function close(target: Session) {
    target.closed = true;
    await target.reader?.cancel().catch(() => {});
    await target.reading;
    // Aborting drops anything still queued: a pulled device never drains it.
    await target.writer?.abort().catch(() => {});
    await target.port.close().catch(() => {});
  }

  function lose(target: Session) {
    if (session !== target || target.closed) return;
    session = null;
    // A handshake in progress reports its own failure.
    if (status !== 'connecting') setStatus('lost');
    void close(target);
  }

  function receive(target: Session, line: string) {
    const event = parseEvent(line);
    if (!event || target.closed) return;
    if (event.event === 'master' || event.event === 'ready') target.greet?.(event.proto ?? 1);
    for (const listener of [...eventListeners]) listener(event);
  }

  async function read(target: Session) {
    const decoder = new TextDecoder();
    let pending = '';
    let stream = target.port.readable;
    // After a recoverable error (framing, overrun) the port offers a new stream; after a fatal one it offers none.
    while (stream && !target.closed) {
      const reader = stream.getReader();
      target.reader = reader;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (pending + decoder.decode(value, { stream: true })).split('\n');
          pending = lines.pop()!.slice(-MAX_LINE);
          for (const line of lines) receive(target, line.trim());
        }
        break;
      } catch {
        pending = '';
      } finally {
        reader.releaseLock();
        target.reader = undefined;
      }
      stream = target.port.readable === stream ? null : target.port.readable;
    }
    // Deferred: `close` waits for this read loop.
    queueMicrotask(() => lose(target));
  }

  function write(target: Session, command: MasterCommand) {
    target.writer?.write(new TextEncoder().encode(encodeCommand(command))).catch(() => lose(target));
  }

  /** Asks for the status until the Master names its protocol; null when it never does. */
  async function handshake(target: Session): Promise<number | null> {
    for (let attempt = 0; attempt < HANDSHAKE_ATTEMPTS && !target.closed; attempt += 1) {
      const proto = await new Promise<number | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), replyMs);
        target.greet = (value) => { clearTimeout(timer); resolve(value); };
        write(target, { cmd: 'status' });
      });
      target.greet = undefined;
      if (proto !== null) return proto;
    }
    return null;
  }

  async function open(port: Port, mine: number): Promise<LinkStatus> {
    try {
      await port.open({ baudRate: BAUD_RATE, bufferSize: 4096 });
    } catch {
      return 'busy';
    }
    const target: Session = { port, closed: false };
    try {
      // The Master treats the computer as connected only with both signals set.
      await port.setSignals({ dataTerminalReady: true, requestToSend: true });
      target.writer = port.writable!.getWriter();
    } catch {
      await close(target);
      return 'busy';
    }
    if (mine !== generation) {
      await close(target);
      return 'idle';
    }
    session = target;
    target.reading = read(target);
    const proto = await handshake(target);
    if (session === target && proto !== null && proto >= HOST_PROTOCOL) return 'ready';
    if (session === target) session = null;
    // The port is released, so the firmware can be flashed without closing the page.
    await close(target);
    return proto === null ? 'unresponsive' : 'outdated';
  }

  /** Connects to the first of the ports that turns out to be a Master; `otherwise` is the status when none does. */
  async function attempt(ports: Port[], mine: number, otherwise?: LinkStatus) {
    setStatus('connecting');
    let result: LinkStatus = 'idle';
    for (const port of ports) {
      result = await open(port, mine);
      if (mine !== generation) return;
      if (result === 'ready' || result === 'outdated') break;
    }
    setStatus(result === 'ready' ? result : otherwise ?? result);
  }

  async function release(farewell?: MasterCommand) {
    generation += 1;
    const mine = generation;
    const current = session;
    session = null;
    if (current) {
      // Closing drops whatever is still queued, so the last command gets a moment to leave first.
      const sent = farewell && current.writer?.write(new TextEncoder().encode(encodeCommand(farewell))).catch(() => {});
      if (sent) await Promise.race([sent, new Promise((resolve) => setTimeout(resolve, FAREWELL_MS))]);
      await close(current);
    }
    return mine;
  }

  async function resume(otherwise: LinkStatus = 'idle') {
    const serial = webSerial();
    if (!serial || session) return;
    const mine = generation;
    const ports = await serial.getPorts();
    if (ports.length && mine === generation && !session) await attempt(ports, mine, otherwise);
  }

  const reconnect = () => { if (status === 'lost') void resume('lost'); };

  function watch() {
    if (watching) return;
    watching = true;
    webSerial()?.addEventListener('connect', reconnect);
  }

  return {
    getStatus: () => status,
    subscribe(listener: () => void) {
      statusListeners.add(listener);
      return () => { statusListeners.delete(listener); };
    },
    onEvent(listener: (event: MasterEvent) => void) {
      eventListeners.add(listener);
      return () => { eventListeners.delete(listener); };
    },
    /** Asks the user to pick the port, so it must be called from a click. Dismissing the picker changes nothing. */
    async connect() {
      const serial = webSerial();
      if (!serial) return;
      let port: Port;
      try {
        port = await serial.requestPort();
      } catch {
        return;
      }
      watch();
      await attempt([port], await release());
    },
    /** Reconnects without a prompt to a port the user picked earlier, for a reloaded Host. */
    async resume() {
      watch();
      await resume();
    },
    async disconnect() {
      webSerial()?.removeEventListener('connect', reconnect);
      watching = false;
      // Buttons must not stay armed or lit for a game that is no longer watching them.
      await release(status === 'ready' ? { cmd: 'reset' } : undefined);
      setStatus('idle');
    },
    /** Dropped unless the link is ready: after a reconnect the Host sends its current state anew. */
    send(command: MasterCommand) {
      if (session && status === 'ready') write(session, command);
    },
  };
}
