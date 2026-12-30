import { defineConfig, devices } from '@playwright/test';
import { APP_URL, appServer, expectOptions, MOCK_URL, mockServer, recording } from './playwright.shared';
import { MOCK_TRANSPORT_SPECS } from './tests/e2e/mockTransportSpecs';

const pwaSpec = /pwa(-update-toast)?\.spec\.ts/;
const mockTransportSpecs = new RegExp(`(${MOCK_TRANSPORT_SPECS.join('|')})\\.spec\\.ts`);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // As in the cross-browser config: whole-game specs take 20 s and more on a busy runner, too close to the default 30 s.
  timeout: 60_000,
  // GitHub runners have 4 cores; Playwright would use only half of them by default.
  workers: process.env.CI ? 4 : undefined,
  // A flaky test is retried once in CI and reported as flaky instead of failing the run.
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  expect: expectOptions,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: APP_URL,
    serviceWorkers: 'block',
    ...recording,
  },
  projects: [
    // Library, creator and Practice without motion: a click aimed while the library smoothly scrolls to an imported quiz can miss.
    // The game specs below keep the animations on.
    { name: 'default', testIgnore: [mockTransportSpecs, pwaSpec], use: { reducedMotion: 'reduce' } },
    {
      name: 'pwa',
      testMatch: pwaSpec,
      use: { serviceWorkers: 'allow' },
    },
    {
      // Specs that need a working Room run against a build where `trystero` is replaced by an
      // in-browser stub (tests/e2e/mocks/trystero.ts).
      name: 'mock-transport',
      testMatch: mockTransportSpecs,
      use: { baseURL: MOCK_URL },
    },
  ],
  webServer: [appServer, mockServer],
});
