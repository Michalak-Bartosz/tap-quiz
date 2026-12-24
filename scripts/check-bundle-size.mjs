// Fails when the entry bundle grows past its budget. Run after `npm run build`.
// The budget is a ratchet: lower it when the bundle shrinks, raise it only on purpose and say why in the PR.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGETS = {
  // Entry bundle: React, the app shell, Host and Player hooks, schemas (zod/mini). Language tables, the Player's
  // in-room screens and Setup are chunks of their own; the MQTT client loads only when that fallback path opens.
  main: { rawKb: 582, gzipKb: 188 },
  // Loaded only when a Room is opened or joined (Nostr signalling and WebRTC).
  p2p: { rawKb: 162, gzipKb: 57 },
  // One language table (the visitor's own) loads next to the entry bundle.
  'dictionaries.en': { rawKb: 48, gzipKb: 17 },
  'dictionaries.pl': { rawKb: 51, gzipKb: 19 },
};

const dir = new URL('../dist/assets/', import.meta.url);
let failed = false;
for (const [name, budget] of Object.entries(BUDGETS)) {
  const file = readdirSync(dir).find((entry) => entry.startsWith(`${name}-`) && entry.endsWith('.js'));
  if (!file) { console.error(`No ${name} bundle in dist/assets; run the build first.`); process.exit(2); }
  const bytes = readFileSync(new URL(file, dir));
  const rawKb = bytes.length / 1000;
  const gzipKb = gzipSync(bytes).length / 1000;
  const ok = rawKb <= budget.rawKb && gzipKb <= budget.gzipKb;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${rawKb.toFixed(0)} kB (budget ${budget.rawKb}), gzip ${gzipKb.toFixed(0)} kB (budget ${budget.gzipKb})`);
}
process.exit(failed ? 1 : 0);
