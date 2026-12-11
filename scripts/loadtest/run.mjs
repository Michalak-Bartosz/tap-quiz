#!/usr/bin/env node
// Repeatable load test: one Host and N real Player pages in headless Chromium against a production
// build, with real Trystero signalling over a local Nostr relay and real WebRTC data channels.
// Not part of CI. Usage: node scripts/loadtest/run.mjs --players 30 [--questions 3] [--join-batch 5]
//   [--chromium /path/to/chrome] [--payload-compression true|false] [--skip-build] [--out loadtest-results/run.json]
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { startRelay } from './relay.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((arg, index, all) => {
  if (!arg.startsWith('--')) return [];
  const next = all[index + 1];
  return [arg.slice(2), next && !next.startsWith('--') ? next : 'true'];
}).filter((entry) => entry.length));
const PLAYERS = Number(args.players ?? 20);
const QUESTIONS = Number(args.questions ?? 3);
const JOIN_BATCH = Number(args['join-batch'] ?? 5);
const CONTEXTS = Number(args.contexts ?? 1);
const RELAY_PORT = Number(args['relay-port'] ?? 7777);
const WEB_PORT = Number(args['web-port'] ?? 4177);
const OUT_DIR = 'dist-loadtest';
const BASE = `http://127.0.0.1:${WEB_PORT}/tap-quiz/`;
const MAX_ROOM = 60;

const log = (...parts) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s]`, ...parts);
const T0 = Date.now();
const pct = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]);
};
const summary = (values) => ({ n: values.length, min: pct(values, 0), p50: pct(values, 0.5), p95: pct(values, 0.95), max: pct(values, 1) });

const relay = await startRelay({ port: RELAY_PORT });
log(`local Nostr relay on ${relay.url}`);

if (args['skip-build'] !== 'true') {
  log('building production bundle against the local relay');
  const build = spawnSync('npx', ['vite', 'build', '--outDir', OUT_DIR, '--emptyOutDir'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_NOSTR_RELAY_URLS: relay.url,
      // MQTT is the public-broker fallback; point it at a closed port so it fails fast and offline.
      VITE_MQTT_BROKER_URLS: 'ws://127.0.0.1:59999',
      VITE_PAYLOAD_COMPRESSION_ENABLED: args['payload-compression'] ?? 'true',
      VITE_PAYLOAD_ENCRYPTION_ENABLED: args['payload-encryption'] ?? 'true',
      VITE_HOST_DISCOVERY_TIMEOUT_MS: '60000',
    },
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
const server = spawn('npx', ['vite', 'preview', '--outDir', OUT_DIR, '--host', '127.0.0.1', '--port', String(WEB_PORT), '--strictPort'], { stdio: 'ignore' });
for (let attempt = 0; attempt < 60; attempt += 1) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
  await sleep(500);
}

const browser = await chromium.launch({
  ...(args.chromium || process.env.CHROMIUM_PATH ? { executablePath: args.chromium ?? process.env.CHROMIUM_PATH } : {}),
  args: [
    '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--no-sandbox',
  ],
});
const cleanup = async () => {
  await browser.close().catch(() => undefined);
  server.kill();
  await relay.close();
};
process.on('uncaughtException', async (error) => {
  console.error(error);
  mkdirSync('loadtest-results', { recursive: true });
  await host?.screenshot({ path: 'loadtest-results/failure-host.png' }).catch(() => undefined);
  await cleanup();
  process.exit(1);
});
process.on('SIGINT', () => { void cleanup().then(() => process.exit(130)); });

const quiz = {
  title: 'Load test quiz',
  description: '',
  questions: Array.from({ length: QUESTIONS }, (_, index) => ({
    id: `q${index}`, text: `Question ${index + 1}: 2 + 2?`, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 120,
  })),
};
const seed = () => {
  if (localStorage.getItem('tapquiz_settings_v1')) return;
  if (!window.__autoEnd) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
  localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'load-quiz', quiz: window.__loadQuiz }]));
};
// Counts data-channel traffic and event-loop lag in every page so the report can attribute them.
const probes = () => {
  const lt = window.__lt = { sentMsgs: 0, sentBytes: 0, maxMsg: 0, lagMax: 0, lagSum: 0, lagN: 0, lagOver50: 0 };
  lt.pcCreated = 0;
  const NativePC = window.RTCPeerConnection;
  window.RTCPeerConnection = new Proxy(NativePC, { construct(target, argv) { lt.pcCreated += 1; return Reflect.construct(target, argv); } });
  const send = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function patched(data) {
    const size = typeof data === 'string' ? data.length : data.byteLength ?? data.size ?? 0;
    lt.sentMsgs += 1;
    lt.sentBytes += size;
    if (size > lt.maxMsg) lt.maxMsg = size;
    return send.call(this, data);
  };
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const lag = Math.max(0, now - last - 50);
    last = now;
    lt.lagMax = Math.max(lt.lagMax, lag);
    lt.lagSum += lag;
    lt.lagN += 1;
    if (lag > 50) lt.lagOver50 += 1;
  }, 50);
};

const contexts = [];
for (let index = 0; index < CONTEXTS; index += 1) {
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 360, height: 640 } });
  await context.addInitScript((auto) => { window.__autoEnd = auto; }, args['auto-end'] === 'true');
  await context.addInitScript((q) => { window.__loadQuiz = q; }, quiz);
  await context.addInitScript(seed);
  await context.addInitScript(probes);
  contexts.push(context);
}

const report = { when: new Date().toISOString(), players: PLAYERS, questions: QUESTIONS, contexts: CONTEXTS, node: process.version, phases: {} };
let phaseName = 'setup';
const samples = [];

// ---- Host
const hostContext = contexts[0];
const host = await hostContext.newPage();
await host.setViewportSize({ width: 1280, height: 720 });
const hostCdp = await hostContext.newCDPSession(host);
await hostCdp.send('Performance.enable');
const PROFILE = args.profile === 'true';
if (PROFILE) { await hostCdp.send('Profiler.enable'); await hostCdp.send('Profiler.setSamplingInterval', { interval: 1000 }); }
const hostConsole = { warnings: 0, errors: 0 };
const hostTail = [];
host.on('console', (message) => {
  hostTail.push(`${message.type()} ${message.text().slice(0, 300)}`); if (hostTail.length > 40) hostTail.shift();
  if (message.type() === 'warning') hostConsole.warnings += 1;
  if (message.type() === 'error') hostConsole.errors += 1;
});
await host.goto('/');
await host.locator('.quiz-card').filter({ hasText: 'Load test quiz' }).locator('.quiz-select').click();
await host.getByRole('button', { name: /Set up a Room/ }).click();
await host.getByRole('button', { name: /Create Room/ }).click();
const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
log('Room created');

const metric = (list, name) => list.metrics.find((item) => item.name === name)?.value ?? 0;
let lastSample = { wall: Date.now(), task: metric(await hostCdp.send('Performance.getMetrics'), 'TaskDuration'), script: 0 };
const sampler = setInterval(async () => {
  try {
    const list = await hostCdp.send('Performance.getMetrics');
    const now = Date.now();
    const task = metric(list, 'TaskDuration');
    samples.push({
      phase: phaseName,
      cpuPct: Math.min(100, ((task - lastSample.task) / ((now - lastSample.wall) / 1000)) * 100),
      heapMb: metric(list, 'JSHeapUsedSize') / 1048576,
      domNodes: metric(list, 'Nodes'),
    });
    lastSample = { wall: now, task };
  } catch { /* page closed */ }
}, 1000);
const setPhase = (name) => { phaseName = name; log(`-- phase: ${name}`); };
const resetProbes = (pages) => Promise.all(pages.map((page) => page.evaluate(() => {
  Object.assign(window.__lt, { sentMsgs: 0, sentBytes: 0, maxMsg: 0, lagMax: 0, lagSum: 0, lagN: 0, lagOver50: 0 });
}).catch(() => undefined)));
const readProbes = async (pages) => (await Promise.all(pages.map((page) => page.evaluate(() => ({ ...window.__lt })).catch(() => null)))).filter(Boolean);
// A second page on the same origin reads the Host's persisted state without touching the Host page.
const monitor = await hostContext.newPage();
await monitor.goto('/');
const readHostState = () => monitor.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('tapquiz_host_session_v1') ?? 'null');
  const saved = raw?.hostState;
  if (!saved) return null;
  const players = Object.values(saved.players ?? {});
  return {
    phase: saved.status,
    connected: players.filter((p) => p.connected).length,
    total: players.length,
    answers: Object.fromEntries(Object.entries(saved.roundAnswers ?? {}).map(([token, answer]) => [token, answer.timestamp])),
  };
});
const waitFor = async (predicate, timeoutMs, label) => {
  const started = Date.now();
  for (;;) {
    const value = await predicate();
    if (value) return Date.now() - started;
    if (Date.now() - started > timeoutMs) throw new Error(`Timed out waiting for ${label}`);
    await sleep(200);
  }
};

// ---- Players join
setPhase('join');
await resetProbes([host]);
const players = [];
const consoleTail = [];
const joinMs = [];
const joinFailures = [];
const joinAll = async () => {
  for (let first = 0; first < PLAYERS; first += JOIN_BATCH) {
    const batch = [];
    for (let index = first; index < Math.min(PLAYERS, first + JOIN_BATCH); index += 1) {
      batch.push((async () => {
        // Separate contexts give Players their own storage and Trystero identity, like separate phones.
        const context = CONTEXTS > 1 ? contexts[1 + (index % (CONTEXTS - 1))] : contexts[0];
        const page = await context.newPage();
        await page.goto(link);
        await page.getByLabel('Your name').fill(`Player ${index + 1}`);
        const started = Date.now();
        await page.getByRole('button', { name: /Join/ }).click();
        try {
          await page.locator('.player-waiting').waitFor({ timeout: 90_000 });
          joinMs.push(Date.now() - started);
          players[index] = page;
          if (index === 0) page.on('console', (m) => { consoleTail.push(`${m.type()} ${m.text().slice(0, 300)}`); if (consoleTail.length > 40) consoleTail.shift(); });
        } catch {
          joinFailures.push(index + 1);
          players[index] = page;
        }
      })());
    }
    await Promise.all(batch);
    log(`joined ${Math.min(PLAYERS, first + JOIN_BATCH)}/${PLAYERS} (failures ${joinFailures.length}, last batch p50 ${pct(joinMs.slice(-JOIN_BATCH), 0.5)} ms)`);
  }
};
const joinStarted = Date.now();
await joinAll();
const joinedOk = PLAYERS - joinFailures.length;
await waitFor(async () => (await readHostState())?.total >= joinedOk, 30_000, 'Host roster').catch(async () => log('roster wait timed out', JSON.stringify(await readHostState()), await monitor.evaluate(() => { const v = localStorage.getItem('tapquiz_host_session_v1'); return v ? Object.keys(JSON.parse(v)).join(',') + ' ' + JSON.stringify(Object.keys(JSON.parse(v).players ?? {})) : 'none'; })));
report.phases.join = {
  wallMs: Date.now() - joinStarted,
  joinMs: summary(joinMs),
  failures: joinFailures.length,
  hostRoster: (await readHostState())?.total,
  hostProbe: (await readProbes([host]))[0],
};

// ---- Round: burst of answers
const roundStats = [];
const livePlayers = players.filter((_, index) => !joinFailures.includes(index + 1));
for (let question = 0; question < QUESTIONS; question += 1) {
  setPhase(`question-${question + 1}`);
  await resetProbes([host]);
  if (question === 0) await host.getByRole('button', { name: /Start game/ }).click();
  else await host.getByRole('button', { name: /Next question/ }).click();
  const startedAt = Date.now();
  const startMs = await waitFor(() => Promise.all(livePlayers.map((page) => page.locator('.answering-page').count())).then((counts) => counts.every(Boolean)), 60_000, 'all Players on the question').catch(() => -1);
  // Everyone taps at the same instant (+1 s head-room) so the Host sees a true burst.
  const fireAt = Date.now() + 1500;
  const clicks = await Promise.all(livePlayers.map((page) => page.evaluate(async (at) => {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, at - Date.now())));
    const clickedAt = Date.now();
    document.querySelectorAll('.answer-option')[1]?.click();
    return clickedAt;
  }, fireAt)));
  await resetProbes([host]);
  const hostProbeBefore = (await readProbes([host]))[0];
  void hostProbeBefore;
  const settled = await waitFor(async () => Object.keys((await readHostState())?.answers ?? {}).length >= livePlayers.length, 60_000, 'all answers').catch(() => -1);
  const state = await readHostState();
  if (question === 0) log('host state sample', JSON.stringify({ ...state, answers: Object.keys(state.answers).length }));
  const tokens = await Promise.all(livePlayers.map((page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? '{}').token)));
  const latencies = tokens.map((token, index) => (state.answers[token] ? state.answers[token] - clicks[index] : null)).filter((value) => value !== null);
  const questionProbe = (await readProbes([host]))[0];
  // End the question and time the fan-out of the result to every phone.
  const endClick = Date.now();
  if (args['auto-end'] !== 'true') await host.getByRole('button', { name: /End question/ }).click();
  const resultMs = await waitFor(() => Promise.all(livePlayers.map((page) => page.locator('.result-page').count())).then((counts) => counts.every(Boolean)), 60_000, 'all Players on the result').catch(() => -1);
  const resultProbe = (await readProbes([host]))[0];
  roundStats.push({
    question: question + 1,
    startFanoutMs: startMs,
    answersReceived: latencies.length,
    answerLatencyMs: summary(latencies),
    allAnswersSettledMs: settled,
    hostDuringAnswers: questionProbe,
    resultFanoutMs: resultMs,
    hostDuringResult: resultProbe,
    endClickToNow: Date.now() - endClick,
    startedAt,
  });
  log(`question ${question + 1}: answers ${latencies.length}/${livePlayers.length}, latency p50/p95 ${pct(latencies, 0.5)}/${pct(latencies, 0.95)} ms, result fan-out ${resultMs} ms`);
}
report.phases.rounds = roundStats;

const startProfile = () => PROFILE && hostCdp.send('Profiler.start');
const stopProfile = async (label) => {
  if (!PROFILE) return;
  const { profile } = await hostCdp.send('Profiler.stop');
  const self = new Map();
  const dt = profile.timeDeltas; const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id); const key = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0)); });
  const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${(v / 1000).toFixed(0)}ms ${k}`);
  log(`profile ${label} (self time):\n  ` + top.join('\n  '));
};
// ---- Reconnect storm: every phone reloads at once (the app resumes saved sessions automatically).
setPhase('reconnect-storm');
await resetProbes([host]);
const stormStarted = Date.now();
await startProfile();
await Promise.all(livePlayers.map(async (page) => {
  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click({ timeout: 3_000 }).catch(() => undefined);
}));
const stormWatch = setInterval(async () => {
  log('storm: player0 status', JSON.stringify(await livePlayers[0].evaluate(() => ({ text: document.body.innerText.slice(0, 200).replace(/\n+/g, ' | '), ss: sessionStorage.getItem('tapquiz_player_session_v1') ? 'saved' : 'none' })).catch((e) => String(e))), JSON.stringify(await readHostState().then((st) => ({ c: st?.connected, t: st?.total }))));
}, 5000);
const reconnectMs = await waitFor(async () => {
  const state = await readHostState();
  return state && state.connected >= livePlayers.length;
}, 40_000, 'reconnect storm').catch(() => -1);
clearInterval(stormWatch);
await stopProfile('storm');
if (reconnectMs < 0) {
  log('storm state', JSON.stringify(await readHostState()));
  log('host console tail:\n  ' + hostTail.filter((line) => !line.includes('WebSocket connection') && !line.includes('59999')).slice(-12).join('\n  '));
  log('player 0 console tail:\n  ' + consoleTail.filter((line) => !line.includes('WebSocket connection')).slice(-15).join('\n  '));
  await livePlayers[0].screenshot({ path: 'loadtest-results/failure-player.png' });
}
report.phases.reconnectStorm = { allConnectedMs: reconnectMs, wallMs: Date.now() - stormStarted, hostProbe: (await readProbes([host]))[0] };
log(`reconnect storm: ${reconnectMs} ms for ${livePlayers.length} Players`);

// ---- Wrap up
clearInterval(sampler);
const perPhase = {};
for (const sample of samples) (perPhase[sample.phase] ??= []).push(sample);
report.hostCpuMemory = Object.fromEntries(Object.entries(perPhase).map(([phase, list]) => [phase, {
  cpuAvgPct: Math.round(list.reduce((sum, item) => sum + item.cpuPct, 0) / list.length),
  cpuMaxPct: Math.round(Math.max(...list.map((item) => item.cpuPct))),
  heapMaxMb: Math.round(Math.max(...list.map((item) => item.heapMb))),
  domNodesMax: Math.round(Math.max(...list.map((item) => item.domNodes))),
}]));
const playerProbes = await readProbes([livePlayers[0], livePlayers[livePlayers.length - 1]]);
report.peerConnections = { host: (await readProbes([host]))[0]?.pcCreated, firstPlayer: playerProbes[0]?.pcCreated, lastPlayer: playerProbes[1]?.pcCreated };
report.samplePlayerProbe = playerProbes[0] ?? null;
report.relay = { ...relay.stats };
report.hostConsole = hostConsole; if (args.tail) console.log(hostTail.join('\n'));
report.playersJoined = livePlayers.length;
report.recommendedCapNote = PLAYERS > MAX_ROOM ? `Test exceeds the app cap of ${MAX_ROOM}` : undefined;
mkdirSync('loadtest-results', { recursive: true });
const out = args.out ?? `loadtest-results/run-${PLAYERS}p-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
log(`report written to ${out}`);
await cleanup();
process.exit(0);
