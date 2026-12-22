import { defineConfig, devices } from '@playwright/test';

// Generates the screenshots embedded in the documentation (`npm run docs:screenshots`).
// It runs against the dev server with the in-browser transport stub, so no network is needed.
export default defineConfig({
  testDir: './tests/docs-screenshots',
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    actionTimeout: 15_000,
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4177/tap-quiz/',
    ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } } : {}),
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4177 --strictPort',
    env: { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500', VITE_E2E_GET_READY: 'off' },
    url: 'http://127.0.0.1:4177/tap-quiz/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
