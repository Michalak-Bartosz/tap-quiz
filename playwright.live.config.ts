// Temporary (never committed): the mock-transport specs against the real transport and public relays.
import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4180/tap-quiz/';
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 150_000,
  workers: 1,
  retries: 0,
  reporter: 'line',
  outputDir: 'test-results/live',
  expect: { timeout: 20_000 },
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: url, serviceWorkers: 'block', screenshot: 'only-on-failure', trace: 'off' },
  webServer: {
    command: 'npx vite build --logLevel warn --outDir node_modules/.cache/dist-live --emptyOutDir && npx vite preview --outDir node_modules/.cache/dist-live --host 127.0.0.1 --port 4180 --strictPort',
    env: { VITE_E2E_GET_READY: 'off' },
    url,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
