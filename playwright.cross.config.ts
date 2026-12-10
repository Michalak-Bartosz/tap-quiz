import { defineConfig, devices } from '@playwright/test';

/**
 * Cross-browser and device emulation: the engines and screens that Chromium on a desktop does not cover (iOS Safari,
 * iPad, Firefox, Android phones, a TV). A curated subset of the mock-transport specs runs on each, so CI stays short
 * and every spec is picked for an engine-specific risk (IndexedDB, storage, layout units, touch, BroadcastChannel).
 * Run one project with `npm run test:e2e:cross -- --project=webkit-iphone`; CI runs one job per project in parallel.
 *
 * Set PW_CHROMIUM_PATH to point the Chromium-based projects at a system Chromium (the sandbox has no Playwright browsers).
 */
const chromiumPath = process.env.PW_CHROMIUM_PATH;
const chromium = chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {};

const spec = (names: string[]) => new RegExp(`(${names.join('|')})\\.spec\\.ts`);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4175/tap-quiz/',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      // Safari on a Mac: IndexedDB, storage quotas, media and the editor.
      name: 'webkit-desktop',
      testMatch: spec(['live-game', 'quiz-creator', 'quiz-library', 'library-storage', 'image-storage', 'practice', 'translations-play', 'host-flow']),
      use: { ...devices['Desktop Safari'] },
    },
    {
      // Safari on an iPhone: the Player controller (touch, safe areas, dynamic viewport, reconnects).
      name: 'webkit-iphone',
      testMatch: spec(['player-flow', 'player-edge', 'player-resume', 'join-edge', 'question-types', 'free-answers', 'back-button', 'edge-flow']),
      use: { ...devices['iPhone 15'] },
    },
    {
      // Safari on an iPad: the Host or a Player on a tablet, plus Practice.
      name: 'webkit-ipad',
      testMatch: spec(['host-flow', 'host-reveal', 'practice', 'room-options', 'host-podium-edge']),
      use: { ...devices['iPad (gen 11)'] },
    },
    {
      name: 'firefox',
      testMatch: spec(['live-game', 'player-flow', 'quiz-creator', 'practice']),
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'android',
      testMatch: spec(['player-flow', 'player-edge', 'join-edge', 'question-types', 'countdown-haptics']),
      use: { ...devices['Pixel 7'], ...chromium },
    },
    {
      // A TV or projector: Chromium on a 1080p screen with no touch and no pointer hover.
      name: 'tv',
      testMatch: spec(['host-tv', 'host-tv-media', 'host-keyboard', 'host-reveal', 'projector-mode']),
      use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, ...chromium },
    },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
    env: { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500' },
    url: 'http://127.0.0.1:4175/tap-quiz/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
