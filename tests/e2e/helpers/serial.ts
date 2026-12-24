/**
 * A Master on a fake `navigator.serial`, behaving like the firmware's host mode, so the real serial code runs against it.
 * The function is self-contained: `context.addInitScript(fakeSerial)` puts it in a page, and unit tests call it on a stubbed
 * `navigator`. Drive it through the returned object (`window.__master` in a page).
 */
export type FakeMaster = {
  /** What the next opening of the port finds. */
  behaviour: { proto: number; silent: boolean; busy: boolean; cancelPicker: boolean };
  /** Every command line received, parsed. */
  commands: Array<Record<string, unknown>>;
  isOpen: () => boolean;
  signals: Record<string, boolean>;
  /** A buzzer's periodic report of a player number's button. */
  heartbeat: (player: number, batteryMv: number) => void;
  /** A press of the button of a player number; an unknown number joins while joining is open. */
  press: (player: number, reactionMs?: number) => void;
  /** Bytes as they are, to cut or glue lines. */
  sendRaw: (text: string) => void;
  unplug: () => void;
  plug: () => void;
  /** "Clear the roster" chosen on the Master's own menu. */
  clearRoster: () => void;
  /** The Master restarts without the port dropping: the round is forgotten and `ready` is sent. */
  reboot: () => void;
};

export function fakeSerial(survivesReload?: unknown): FakeMaster {
  const encoder = new TextEncoder();
  // As a real Master does, keeps its roster (and the browser the granted port) while the page it feeds is reloaded.
  const STORE = 'fake_master';
  const kept = survivesReload === true ? JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as { roster: Array<[number, { player: number; mac: string; name: string }]> } | null : null;
  const roster = new Map<number, { player: number; mac: string; name: string }>(kept?.roster);
  if (survivesReload === true) addEventListener('pagehide', () => { if (granted) sessionStorage.setItem(STORE, JSON.stringify({ roster: [...roster] })); });
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let plugged = true;
  let granted = kept !== null;
  let joining = false;
  let armed: { round: number; skip: number; pressed: Set<number>; at: number } | null = null;
  let round = 0;
  let input = '';

  const sendRaw = (text: string) => controller?.enqueue(encoder.encode(text));
  const emit = (event: Record<string, unknown>) => sendRaw(`${JSON.stringify(event)}\r\n`);
  const protoField = () => (master.behaviour.proto > 1 ? { proto: master.behaviour.proto } : {});
  const macOf = (player: number) => `AA:BB:CC:00:00:${player.toString(16).padStart(2, '0').toUpperCase()}`;

  function handle(command: Record<string, unknown>) {
    master.commands.push(command);
    if (master.behaviour.silent) return;
    const player = command.player as number;
    switch (command.cmd) {
      case 'status':
        emit({ event: 'master', ...protoField(), players: roster.size, online: roster.size, battery_mv: 3980, join: joining });
        break;
      case 'ping': emit({ event: 'pong', armed: armed !== null, players: roster.size }); break;
      case 'roster': emit({ event: 'roster', players: [...roster.values()] }); break;
      case 'list': emit({ event: 'buzzers', list: [...roster.values()].map(({ player: number, mac }) => ({ mac, player: number, battery_mv: 3900, usb: false, age_s: 1 })) }); break;
      case 'count': armed = null; break;
      case 'join': joining = command.on as boolean; armed = null; emit({ event: 'join', on: joining, team_id: -1 }); break;
      case 'arm':
        if (!roster.size) emit({ event: 'error', msg: 'no_players' });
        else if (!armed || command.host === 1) {
          joining = false;
          armed = { round: (round += 1), skip: (command.skip as number) ?? 0, pressed: new Set(), at: performance.now() };
          emit({ event: 'armed', round, players: roster.size, host: command.host === 1, skip: armed.skip });
        }
        break;
      case 'lock':
        if (player && !roster.has(player)) emit({ event: 'error', msg: 'no_player' });
        else {
          armed = null;
          emit({ event: 'locked', player });
        }
        break;
      case 'reset': armed = null; emit({ event: 'reset', status: 'ok' }); break;
      case 'assign':
        roster.set(player, { player, mac: command.mac as string, name: command.name as string });
        emit({ event: 'assigned', ...roster.get(player) });
        break;
      case 'set_name': {
        const entry = roster.get(player);
        if (!entry) break;
        entry.name = command.name as string;
        emit({ event: 'player_updated', player, name: entry.name, team_id: -1 });
        break;
      }
      case 'unassign': if (roster.delete(player)) emit({ event: 'unassigned', player }); break;
      case 'clear_roster': roster.clear(); emit({ event: 'roster_cleared' }); break;
    }
  }

  let readable: ReadableStream<Uint8Array> | null = null;
  let writable: WritableStream<Uint8Array> | null = null;
  const port = {
    get readable() { return readable; },
    get writable() { return writable; },
    async open() {
      if (!plugged || master.behaviour.busy || readable) throw new DOMException('Failed to open serial port.', 'NetworkError');
      input = '';
      readable = new ReadableStream<Uint8Array>({ start: (value) => { controller = value; }, cancel: () => { controller = null; } });
      const decoder = new TextDecoder();
      writable = new WritableStream<Uint8Array>({
        write(chunk) {
          const lines = (input + decoder.decode(chunk, { stream: true })).split('\n');
          input = lines.pop()!;
          // Answers come later, as from a device.
          for (const line of lines) queueMicrotask(() => handle(JSON.parse(line) as Record<string, unknown>));
        },
      });
    },
    async setSignals(signals: Record<string, boolean>) { master.signals = signals; },
    async close() { readable = null; writable = null; controller = null; },
  };

  const serial = Object.assign(new EventTarget(), {
    async requestPort() {
      if (master.behaviour.cancelPicker || !plugged) throw new DOMException('No port selected by the user.', 'NotFoundError');
      granted = true;
      return port;
    },
    async getPorts() { return granted && plugged ? [port] : []; },
  });
  Object.defineProperty(navigator, 'serial', { value: serial, configurable: true });

  const master: FakeMaster = {
    behaviour: { proto: 2, silent: false, busy: false, cancelPicker: false },
    commands: [],
    isOpen: () => readable !== null,
    signals: {},
    press(player, reactionMs) {
      if (!plugged) return;
      if (joining && !roster.has(player)) {
        roster.set(player, { player, mac: macOf(player), name: `Gracz ${player}` });
        emit({ event: 'assigned', ...roster.get(player) });
        emit({ event: 'joined', player, mac: macOf(player) });
      } else if (!roster.has(player)) {
        return;
      } else if (!armed) {
        emit({ event: 'press', player, mac: macOf(player) });
      } else if (!(armed.skip & (1 << (player - 1))) && !armed.pressed.has(player)) {
        armed.pressed.add(player);
        emit({ event: 'buzz', round: armed.round, player, mac: macOf(player), reaction_ms: reactionMs ?? performance.now() - armed.at, synced: true });
      }
    },
    heartbeat(player, batteryMv) {
      emit({ event: 'heartbeat', mac: macOf(player), player: roster.has(player) ? player : 0, battery_mv: batteryMv, usb: false, rssi: -50 });
    },
    sendRaw,
    clearRoster() {
      roster.clear();
      armed = null;
      emit({ event: 'roster_cleared' });
    },
    unplug() {
      plugged = false;
      armed = null;
      controller?.error(new DOMException('The device has been lost.', 'NetworkError'));
      controller = null;
      readable = null;
      serial.dispatchEvent(new Event('disconnect'));
    },
    plug() {
      plugged = true;
      serial.dispatchEvent(new Event('connect'));
    },
    reboot() {
      armed = null;
      joining = false;
      emit({ event: 'ready', master_version: '1.1', ...protoField(), players: roster.size, battery_mv: 3980 });
    },
  };
  (globalThis as { __master?: FakeMaster }).__master = master;
  return master;
}
