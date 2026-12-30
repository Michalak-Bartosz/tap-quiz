import { defineConfig, devices } from '@playwright/test';
import { APP_URL, appServer, expectOptions, MOCK_URL, mockServer, recording } from './playwright.shared';

/**
 * Cross-browser and device emulation: the engines and screens that Chromium on a desktop does not cover (iOS Safari,
 * iPad, Firefox, Android phones, a TV). A curated subset of the mock-transport specs runs on each, so CI stays short
 * and every spec is picked for an engine-specific risk (IndexedDB, storage, layout units, touch, BroadcastChannel).
 * Run one device with `npm run test:e2e:cross -- --project='webkit-iphone*'`; CI runs one job per project in parallel.
 *
 * Set PW_CHROMIUM_PATH to point the Chromium-based projects at a system Chromium (the sandbox has no Playwright browsers).
 */
const chromiumPath = process.env.PW_CHROMIUM_PATH;
const chromium = chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {};

/** Specs that need a working Room run against the in-browser transport stub, as in the main config; the rest use the app as it ships. */
const mockTransportSpecs = new Set([
  'auto-end', 'answer-lock', 'live-game', 'join-edge', 'host-takeover', 'player-flow', 'question-types', 'multi-answer', 'host-flow', 'demo-quizzes', 'free-answers',
  'many-players', 'translations-play', 'room-options', 'host-keyboard', 'host-tv', 'host-podium-edge', 'host-reveal', 'host-tv-media', 'player-edge',
  'player-resume', 'edge-flow', 'chaos-game', 'youtube-controls', 'youtube-practice', 'practice-media-slot', 'youtube-clip-modes', 'youtube-ad-cover', 'practice-answer-size',
  'media-preload-toast', 'host-media-layout', 'countdown-haptics', 'back-button', 'forced-colors', 'large-text', 'long-names', 'host-result-fit',
]);

/**
 * WebKit on a shared runner paints in software: with the Host's running animations a page gets one or two animation frames a
 * second, and Playwright's "stable" check (two identical frames in a row) then waits for ever (seen as a 60 s click timeout on a
 * button that has not moved). Motion is not what these specs check (Chromium's run keeps it), so WebKit runs with reduced motion. Firefox does too: a click aimed while
 * the library smoothly scrolls to an imported quiz lands beside the button.
 */
const calm = { reducedMotion: 'reduce' as const };

const only = (names: string[]) => new RegExp(`(${names.join('|')})\\.spec\\.ts`);

/** One entry per device; `--project=<name>*` runs both halves (mock transport and plain server). */
function device(name: string, specs: string[], use: Record<string, unknown>) {
  const mock = specs.filter((spec) => mockTransportSpecs.has(spec));
  const plain = specs.filter((spec) => !mockTransportSpecs.has(spec));
  return [
    ...(mock.length ? [{ name, testMatch: only(mock), use: { ...use, baseURL: MOCK_URL } }] : []),
    ...(plain.length ? [{ name: `${name}-plain`, testMatch: only(plain), use: { ...use, baseURL: APP_URL } }] : []),
  ];
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // WebKit and Firefox on a shared CI runner are slower than Chromium; the long flows need the room.
  timeout: 60_000,
  workers: process.env.CI ? 4 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  expect: expectOptions,
  use: { ...recording, serviceWorkers: 'block' },
  projects: [
    // Safari on a Mac: IndexedDB, storage quotas, media and the editor.
    ...device('webkit-desktop', ['live-game', 'quiz-creator', 'quiz-library', 'library-storage', 'image-storage', 'practice', 'translations-play', 'host-flow', 'pointer-edges'], { ...devices['Desktop Safari'], ...calm }),
    // Safari on an iPhone: the Player controller (touch, safe areas, dynamic viewport, reconnects).
    ...device('webkit-iphone', ['player-flow', 'player-edge', 'player-resume', 'join-edge', 'question-types', 'multi-answer', 'back-button', 'edge-flow'], { ...devices['iPhone 15'], ...calm }),
    // Safari on an iPad: the Host or a Player on a tablet, plus Practice.
    ...device('webkit-ipad', ['host-flow', 'host-reveal', 'practice', 'practice-media-slot', 'room-options', 'host-podium-edge'], { ...devices['iPad (gen 11)'], ...calm }),
    ...device('firefox', ['live-game', 'player-flow', 'quiz-creator', 'practice'], { ...devices['Desktop Firefox'], ...calm }),
    ...device('android', ['player-flow', 'player-edge', 'join-edge', 'question-types', 'multi-answer', 'countdown-haptics'], { ...devices['Pixel 7'], ...chromium }),
    // A TV or projector: Chromium on a 1080p screen with no touch and no pointer hover.
    ...device('tv', ['host-tv', 'host-tv-media', 'host-keyboard', 'host-reveal', 'projector-mode'], { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, ...chromium }),
  ],
  webServer: [appServer, mockServer],
});
