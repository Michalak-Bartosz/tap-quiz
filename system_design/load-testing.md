# Load testing

`scripts/loadtest/run.mjs` drives one Host and N Player pages in headless Chromium against a production build.
Signalling goes through a local in-process Nostr relay (`scripts/loadtest/relay.mjs`) and the data channels are real
WebRTC over loopback, so the real Trystero stack, encryption and compression are exercised. Public relays are
not used, so relay rate limits are **not** measured. Not part of CI.

```sh
node scripts/loadtest/run.mjs --players 40 --questions 2 --contexts 41 --join-batch 5
# --contexts N+1 gives every Player its own browser context (own storage/identity, like separate phones)
# --chromium /path/to/chrome (or CHROMIUM_PATH) if Playwright's browser is not installed
# --skip-build reuses dist-loadtest; --payload-compression/--payload-encryption false to compare
```

It builds with `VITE_NOSTR_RELAY_URLS` / `VITE_MQTT_BROKER_URLS` (also usable for self-hosted relays), then measures
join time, an all-at-once answer burst (click to Host receipt), result fan-out after "End question", Host CPU, heap and
event-loop lag, data-channel message counts and sizes, `RTCPeerConnection` counts, and a reconnect storm (every phone
reloads at once). Results go to `loadtest-results/*.json`.

## Results (4 vCPU sandbox, Host and all Players share the machine)

| Players | Join, last batch p50 | Answer burst p50 / p95 | Result fan-out | Reconnect storm |
|---|---|---|---|---|
| 20 | 2.3 s | 0.4 s / 0.7 s | 0.1 s | 1.3 s |
| 40, before fixes | 4.0 s | 2.1 s / 3.1 s | 0.2 s | 14.5 s |
| 40, after fixes | 4.2 s | 0.15 s / 0.17 s | 0.2 s | 13.5 s |
| 60, after fixes | 11.9 s | 0.27 s / 0.32 s | 0.6 s | did not finish (56/60 after 40 s) |

## Bottlenecks found

1. **Host did O(N²) work per round** (fixed). Every answer, join or heartbeat re-encoded and sent a STATE to every
   Player, re-validated and persisted the whole Room and re-rendered. The Host main thread sat at 100% CPU with up to 3 s
   of event-loop lag during an answer burst. Now broadcasts, persistence and renders are coalesced
   (`src/app/hostSync.ts`) and unchanged snapshots are not resent: answer latency at 40 Players fell 14x.
2. **Peer ids differed per signalling path** (fixed). Trystero 0.27 gives a peer a different id on Nostr and MQTT, which
   broke sender binding ("sender does not match the connected peer") and the cross-path routing. The app now uses its own
   id, exchanged in the control messages.
3. **Reload on the result screen left the phone disconnected** (fixed); it now reconnects automatically.
4. **Full-mesh WebRTC (open).** Trystero connects every peer to every other peer, although Players only talk to the
   Host. A late joiner at N=60 opens ~100 `RTCPeerConnection`s (Host 133), so joining slows linearly and a reconnect
   storm does not settle. This is the real limit; phones also pay it in memory and battery. Planned fix: a star topology
   (Players connect only to the Host) in a separate change.
5. Per-message cost is small: a STATE is ~6 KB JSON, ~1-2 KB on the wire, encode ~0.6 ms at 40 Players.

## Recommended cap

With the mesh, plan for **about 30 Players per Room** for comfortable joins on real phones; up to 60 works for
joining and answering when Players arrive gradually, but expect slow joins and fragile mass reconnects. The code cap
stays 60 until the star topology lands, after which it can be re-measured.
