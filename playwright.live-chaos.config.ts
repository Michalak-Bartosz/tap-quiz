// Temporary (never committed): chaos games over the real transport and public relays, with the network shim.
import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4181/tap-quiz/';
export default defineConfig({
  testDir: './tests/live-tmp',
  testMatch: /\.spec\.ts$/,
  timeout: 900_000,
  workers: 1,
  retries: 0,
  reporter: 'line',
  outputDir: 'test-results/live-chaos',
  expect: { timeout: 30_000 },
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: url, serviceWorkers: 'block', screenshot: 'only-on-failure', trace: 'off' },
  webServer: {
    command: 'npx vite preview --outDir node_modules/.cache/dist-shim --host 127.0.0.1 --port 4181 --strictPort',
    url,
    reuseExistingServer: true,
  },
});
