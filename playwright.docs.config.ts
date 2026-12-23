import { defineConfig, devices } from '@playwright/test';
import { MOCK_URL, mockServer } from './playwright.shared';

// Generates the screenshots embedded in the documentation (`npm run docs:screenshots`).
// It runs against a build with the in-browser transport stub, so no network is needed.
export default defineConfig({
  testDir: './tests/docs-screenshots',
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    actionTimeout: 15_000,
    ...devices['Desktop Chrome'],
    baseURL: MOCK_URL,
    serviceWorkers: 'block',
    ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } } : {}),
  },
  webServer: mockServer,
});
