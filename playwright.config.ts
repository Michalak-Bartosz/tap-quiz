import { defineConfig, devices } from '@playwright/test';

const pwaSpec = /pwa(-update-toast)?\.spec\.ts/;
const mockTransportSpecs = /(auto-end|buzzer|buzzer-clock|answer-lock|live-game|join-edge|host-takeover|player-flow|question-types|host-flow|invite-panel|demo-quizzes|free-answers|many-players|translations-play|room-options|host-keyboard|host-tv|host-podium-edge|host-reveal|host-tv-media|player-edge|player-resume|edge-flow|chaos-game|youtube-controls|youtube-practice|youtube-clip-modes|youtube-ad-cover|clip-answer-from-start|storage-blocked|toast-host-position|host-team-reveal-tv|practice-answer-size|media-preload-toast|host-media-layout|host-cinema-actions|host-fit|host-fit-narrow|host-floor-fit|countdown-haptics|reveal-image|reveal-image-host|image-crop-parity|back-button|team-names-i18n|round-result|round-momentum|question-pause|get-ready|rematch|reactions|host-lives-roster|practice-media-slot|host-buttons|host-buttons-game|game-flow)\.spec\.ts/;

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
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4174/tap-quiz/',
    trace: 'retain-on-failure',
  },
  projects: [
    // Library, creator and Practice without motion: a click aimed while the library smoothly scrolls to an imported quiz can miss.
    // The game specs below keep the animations on.
    { name: 'default', testIgnore: [mockTransportSpecs, pwaSpec], use: { reducedMotion: 'reduce' } },
    {
      // Runs against the production build served by `vite preview`: the service worker is not registered in dev.
      name: 'pwa',
      testMatch: pwaSpec,
      use: { baseURL: 'http://127.0.0.1:4176/tap-quiz/', serviceWorkers: 'allow' },
    },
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
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4176 --strictPort',
      url: 'http://127.0.0.1:4176/tap-quiz/',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174/tap-quiz/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
      env: { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500', VITE_E2E_GET_READY: 'off' },
      url: 'http://127.0.0.1:4175/tap-quiz/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
