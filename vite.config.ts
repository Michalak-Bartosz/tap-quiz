import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { tapquizPwa } from './pwa/vitePwaPlugin.ts';
import { tapquizLocalePreload } from './build/localePreloadPlugin.ts';

// Content-Security-Policy for the production build only (Vite's dev server needs inline scripts).
// Signalling uses arbitrary public Nostr relays (and MQTT brokers as a fallback), hence `wss:` in connect-src.
// Self-hosted relays (VITE_NOSTR_RELAY_URLS / VITE_MQTT_BROKER_URLS) may use ws:// (the load-test relay does).
const customSignaling = [process.env.VITE_NOSTR_RELAY_URLS, process.env.VITE_MQTT_BROKER_URLS]
  .flatMap((value) => (value ?? '').split(',')).map((url) => url.trim()).filter((url) => url.startsWith('ws://'));
const csp = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com https://w.soundcloud.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://w.soundcloud.com",
  ['connect-src', "'self'", 'wss:', 'https:', ...customSignaling].join(' '),
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  base: '/tap-quiz/',
  // The e2e mock server swaps a dependency, so it needs its own optimized-deps cache.
  cacheDir: process.env.TAPQUIZ_E2E_MOCK_TRANSPORT === 'true' ? 'node_modules/.vite-mock' : 'node_modules/.vite',
  plugins: [
    react(),
    tapquizLocalePreload(),
    tapquizPwa(fileURLToPath(new URL('./pwa/sw.template.js', import.meta.url))),
    {
      name: 'tapquiz-csp',
      apply: 'build',
      transformIndexHtml: () => [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
        injectTo: 'head-prepend',
      }],
    },
  ],
  build: {
    // GitHub Pages serves 404.html for unknown addresses.
    rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), notFound: fileURLToPath(new URL('./404.html', import.meta.url)) } },
  },
  resolve: {
    alias: process.env.TAPQUIZ_E2E_MOCK_TRANSPORT === 'true'
      ? {
        trystero: fileURLToPath(new URL('./tests/e2e/mocks/trystero.ts', import.meta.url)),
        '@trystero-p2p/mqtt': fileURLToPath(new URL('./tests/e2e/mocks/trystero-mqtt.ts', import.meta.url)),
      }
      : {},
  },
  test: {
    environment: 'node',
    css: { include: /\.css\?raw/ },
    // Every language table is loaded up front: tests read copy synchronously.
    setupFiles: ['./src/i18n/testSetup.ts'],
    include: ['src/**/*.test.ts', 'pwa/**/*.test.ts', 'scripts/**/*.test.mjs'],
    coverage: {
      // Istanbul instruments the source, so files that no test loads still count (as 0 %) instead of vanishing from the report.
      provider: 'istanbul',
      // Logic only: React components and hooks (.tsx and use*.ts) need a browser and are covered by the Playwright suites.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/**/use[A-Z]*.ts', 'src/i18n/testSetup.ts'],
      reporter: ['text-summary', 'json-summary', 'lcov'],
      // A ratchet: raise these when coverage grows, never lower them.
      thresholds: { statements: 79, branches: 74, functions: 78, lines: 82 },
    },
  },
});
