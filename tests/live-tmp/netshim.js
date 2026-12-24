// Temporary (never committed): the `__tapquizMockNet` controls of the e2e stub, for the real transport.
(() => {
  let offline = false, black = false, held = null, delay = null, lastAt = 0;
  const sockets = new Set(), channels = new Set(), pcs = new Set();
  const later = (run) => {
    if (held) { held.push(run); return; }
    if (!delay) { run(); return; }
    lastAt = Math.max(lastAt, Date.now() + delay[0] + Math.random() * (delay[1] - delay[0]));
    setTimeout(() => { try { run(); } catch { /* closed meanwhile */ } }, lastAt - Date.now());
  };
  const mute = (target) => target.addEventListener('message', (event) => { if (black || offline) event.stopImmediatePropagation(); });
  const RealWS = window.WebSocket;
  window.WebSocket = class extends RealWS {
    constructor(url, protocols) {
      super(url, protocols);
      sockets.add(this); mute(this);
      this.addEventListener('close', () => sockets.delete(this));
      if (offline) this.close();
    }
    send(data) { if (black || offline) return; later(() => { if (this.readyState === 1) super.send(data); }); }
  };
  const track = (channel) => {
    if (channels.has(channel)) return channel;
    channels.add(channel); mute(channel);
    const send = channel.send.bind(channel);
    channel.send = (data) => { if (black || offline) return; later(() => { if (channel.readyState === 'open') send(data); }); };
    return channel;
  };
  const RealPC = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends RealPC {
    constructor(config) { super(config); pcs.add(this); this.addEventListener('datachannel', (event) => track(event.channel)); }
    createDataChannel(...args) { return track(super.createDataChannel(...args)); }
  };
  Object.defineProperty(window, '__tapquizMockOffline', { get: () => offline, set: (value) => { offline = value; } });
  window.__tapquizMockNet = [{
    drop() {
      offline = true;
      channels.forEach((channel) => channel.close()); channels.clear();
      sockets.forEach((socket) => socket.close());
      const old = [...pcs]; pcs.clear();
      setTimeout(() => old.forEach((pc) => pc.close()), 100);
    },
    restore() { offline = false; black = false; },
    blackhole() { black = true; },
    hold() { held ??= []; },
    release() { const waiting = held ?? []; held = null; waiting.forEach(later); },
    delay(min, max) { delay = max ? [min, max] : null; },
  }];
})();
