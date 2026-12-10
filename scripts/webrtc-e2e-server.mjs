#!/usr/bin/env node
// Server for the real-WebRTC e2e suite (playwright.webrtc.config.ts): a local Nostr relay for signalling plus a
// production build that talks to it, so Trystero opens real RTCPeerConnections and data channels between pages.
// Stays running until it is stopped; Playwright starts and stops it.
import { spawn, spawnSync } from 'node:child_process';
import { startRelay } from './loadtest/relay.mjs';

const RELAY_PORT = Number(process.env.WEBRTC_RELAY_PORT ?? 7778);
const WEB_PORT = Number(process.env.WEBRTC_WEB_PORT ?? 4177);
const OUT_DIR = 'dist-webrtc';

const relay = await startRelay({ port: RELAY_PORT });
console.log(`local Nostr relay on ${relay.url}`);

const build = spawnSync('npx', ['vite', 'build', '--outDir', OUT_DIR, '--emptyOutDir'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_NOSTR_RELAY_URLS: relay.url,
    // MQTT is the public-broker fallback; a closed port fails fast and keeps the suite offline.
    VITE_MQTT_BROKER_URLS: 'ws://127.0.0.1:59999',
    VITE_HOST_DISCOVERY_TIMEOUT_MS: '20000',
  },
});
if (build.status !== 0) { await relay.close(); process.exit(build.status ?? 1); }

const preview = spawn('npx', ['vite', 'preview', '--outDir', OUT_DIR, '--host', '127.0.0.1', '--port', String(WEB_PORT), '--strictPort'], { stdio: 'inherit' });
const stop = async () => { preview.kill(); await relay.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
preview.on('exit', () => process.exit(1));
