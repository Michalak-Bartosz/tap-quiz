// Temporary (never committed): the mock-transport specs against the real transport and public relays.
import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4181/tap-quiz/';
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
    command: 'npx vite preview --outDir node_modules/.cache/dist-shim --host 127.0.0.1 --port 4181 --strictPort',
    url,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
