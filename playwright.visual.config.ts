import { defineConfig, devices } from '@playwright/test';

/**
 * Visual + accessibility + overflow suite. Slow, so it is NOT part of `npm run test:e2e`.
 * Run with `npm run test:visual`; refresh baselines with `npm run test:visual:update`.
 * Snapshots live in tests/visual/__snapshots__ and are only valid on Linux (CI image).
 */
export default defineConfig({
  testDir: './tests/visual',
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4175/tap-quiz/',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
    env: { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500', VITE_E2E_GET_READY: 'off' },
    url: 'http://127.0.0.1:4175/tap-quiz/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
