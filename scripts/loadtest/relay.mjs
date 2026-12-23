// Minimal in-process Nostr relay (NIP-01 subset) for load tests: enough for Trystero's signalling
// (kind 2xxxx events tagged "x", REQ with kinds/since/#x filters). As on a real relay, ephemeral events (kinds 20000-29999)
// only reach who is subscribed now; other events are kept in memory and replayed to late subscribers.
import { WebSocketServer } from 'ws';

export function startRelay({ port = 0, host = '127.0.0.1' } = {}) {
  const wss = new WebSocketServer({ port, host });
  const events = [];
  const subs = new Map(); // socket -> Map(subId -> filters)
  const stats = { connections: 0, events: 0, reqs: 0, bytesIn: 0, bytesOut: 0 };

  const matches = (filter, event) => {
    if (filter.kinds && !filter.kinds.includes(event.kind)) return false;
    if (filter.since && event.created_at < filter.since) return false;
    if (filter.ids && !filter.ids.includes(event.id)) return false;
    if (filter.authors && !filter.authors.includes(event.pubkey)) return false;
    for (const [key, wanted] of Object.entries(filter)) {
      if (!key.startsWith('#')) continue;
      const values = event.tags.filter((tag) => tag[0] === key.slice(1)).map((tag) => tag[1]);
      if (!wanted.some((value) => values.includes(value))) return false;
    }
    return true;
  };
  const send = (socket, message) => {
    const text = JSON.stringify(message);
    stats.bytesOut += text.length;
    if (socket.readyState === 1) socket.send(text);
  };

  wss.on('connection', (socket) => {
    stats.connections += 1;
    subs.set(socket, new Map());
    socket.on('message', (raw) => {
      stats.bytesIn += raw.length;
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      const [type, ...rest] = message;
      if (type === 'EVENT') {
        const event = rest[0];
        stats.events += 1;
        if (event.kind < 20_000 || event.kind >= 30_000) events.push(event);
        if (events.length > 20_000) events.splice(0, 5_000);
        send(socket, ['OK', event.id, true, '']);
        for (const [other, bySub] of subs) {
          for (const [subId, filters] of bySub) {
            if (filters.some((filter) => matches(filter, event))) send(other, ['EVENT', subId, event]);
          }
        }
      } else if (type === 'REQ') {
        stats.reqs += 1;
        const [subId, ...filters] = rest;
        subs.get(socket)?.set(subId, filters);
        for (const event of events) if (filters.some((filter) => matches(filter, event))) send(socket, ['EVENT', subId, event]);
        send(socket, ['EOSE', subId]);
      } else if (type === 'CLOSE') {
        subs.get(socket)?.delete(rest[0]);
      }
    });
    socket.on('close', () => subs.delete(socket));
    socket.on('error', () => undefined);
  });

  return new Promise((resolve) => wss.on('listening', () => resolve({
    url: `ws://${host}:${wss.address().port}`,
    stats,
    close: () => new Promise((done) => { for (const client of wss.clients) client.terminate(); wss.close(() => done()); }),
  })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const relay = await startRelay({ port: Number(process.env.PORT) || 7777 });
  console.log(`Nostr relay for load tests listening on ${relay.url}`);
}
