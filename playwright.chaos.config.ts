import { defineConfig, devices } from '@playwright/test';
import { expectOptions, MOCK_URL, mockServer, recording } from './playwright.shared';

/** Seeded random games (tests/chaos). Run nightly and by hand; not part of the required check. */
export default defineConfig({
  testDir: './tests/chaos',
  fullyParallel: true,
  timeout: 600_000,
  workers: process.env.CI ? 4 : undefined,
  // A seed that fails once is a finding, not a flake to retry away.
  retries: 0,
  reporter: 'list',
  expect: expectOptions,
  use: { ...devices['Desktop Chrome'], baseURL: MOCK_URL, serviceWorkers: 'block', ...recording, trace: process.env.CHAOS_TRACE ? 'retain-on-failure' : 'off' },
  webServer: [mockServer],
});
