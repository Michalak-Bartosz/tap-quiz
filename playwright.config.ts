import { defineConfig, devices } from '@playwright/test';

const mockTransportSpecs = /(host-takeover|player-flow|question-types|host-flow|many-players)\.spec\.ts/;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4174/tap-quiz/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'default', testIgnore: mockTransportSpecs },
    {
      // Specs that need a working Room run against a build where `trystero` is replaced by an
      // in-browser stub (tests/e2e/mocks/trystero.ts).
      name: 'mock-transport',
      testMatch: mockTransportSpecs,
      use: { baseURL: 'http://127.0.0.1:4175/tap-quiz/' },
    },
  ],
  webServer: [
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174/tap-quiz/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
      env: { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500' },
      url: 'http://127.0.0.1:4175/tap-quiz/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
