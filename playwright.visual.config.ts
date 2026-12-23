import { defineConfig, devices } from '@playwright/test';
import { MOCK_URL, mockServer, recording } from './playwright.shared';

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
    baseURL: MOCK_URL,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    ...recording,
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: mockServer,
});
