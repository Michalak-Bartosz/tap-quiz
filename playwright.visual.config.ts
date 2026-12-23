import { defineConfig, devices } from '@playwright/test';
import { MOCK_URL, mockServer, recording } from './playwright.shared';

/**
 * How the app looks: layout and accessibility rules on every screen, plus reference pictures of the key ones. Its own
 * suite (not part of `npm run test:e2e`), run by CI when the look can have changed.
 * Run with `npm run test:visual`; refresh baselines with `npm run test:visual:update`.
 * Snapshots live in tests/visual/__snapshots__ and are only valid on Linux (CI image).
 */
export default defineConfig({
  testDir: './tests/visual',
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
  fullyParallel: true,
  workers: process.env.CI ? 4 : undefined,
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
