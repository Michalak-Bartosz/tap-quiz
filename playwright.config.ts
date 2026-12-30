import { defineConfig, devices } from '@playwright/test';
import { APP_URL, appServer, expectOptions, MOCK_URL, mockServer, recording } from './playwright.shared';

const pwaSpec = /pwa(-update-toast)?\.spec\.ts/;
const mockTransportSpecs = /(auto-end|buzzer|buzzer-clock|answer-lock|live-game|join-edge|host-takeover|player-flow|question-types|host-flow|invite-panel|demo-quizzes|free-answers|many-players|translations-play|room-options|host-keyboard|host-tv|host-podium-edge|host-reveal|host-tv-media|player-edge|player-resume|edge-flow|chaos-game|youtube-controls|youtube-practice|youtube-clip-modes|youtube-ad-cover|youtube-cut|soundcloud|clip-answer-from-start|storage-blocked|toast-host-position|host-team-reveal-tv|practice-answer-size|media-preload-toast|host-media-layout|host-cinema-actions|host-fit|host-fit-narrow|host-floor-fit|countdown-haptics|reveal-image|reveal-image-host|image-crop-parity|back-button|team-names-i18n|round-result|double-click|round-momentum|question-pause|get-ready|rematch|reactions|host-lives-roster|practice-media-slot|host-buttons|host-buttons-game|game-flow|long-names|corrections|phone-layout|lobby-controls|host-recovery|player-extras|clip-controls|rule-controls|host-crowd-ranking|team-screens-fit|multi-answer|projector-fit|forced-colors|large-text|keyboard-focus|cinema-picture|first-steps|host-result-fit|host-short-screen)\.spec\.ts/;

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
