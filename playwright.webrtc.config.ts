import { defineConfig, devices } from '@playwright/test';

/**
 * Real WebRTC between pages: no transport mock. `scripts/webrtc-e2e-server.mjs` runs a local Nostr relay and a production
 * build that signals through it, and Chromium opens real peer connections over the loopback interface (the flags let it
 * offer loopback candidates and stop it hiding them behind mDNS names). Public relays and STUN are not needed, so the
 * suite works on CI runners. What it cannot tell: whether a given public relay or a carrier network lets WebRTC through.
 */
export default defineConfig({
  testDir: './tests/webrtc',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4177/tap-quiz/',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    launchOptions: {
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
      args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', '--no-sandbox'],
    },
  },
  webServer: {
    command: 'node scripts/webrtc-e2e-server.mjs',
    url: 'http://127.0.0.1:4177/tap-quiz/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
