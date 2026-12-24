import { defineConfig } from '@playwright/test';
import webrtc from './playwright.webrtc.config';

/**
 * Games with a phone browser in a real mobile OS: Chrome on an Android emulator or Safari on an iOS simulator (`DEVICE=ios`),
 * with the Host in desktop Chromium on the same machine. Signalling, the build and WebRTC are those of the webrtc suite.
 * The emulator or simulator has to be running already; see .github/workflows/devices.yml.
 */
export default defineConfig({
  ...webrtc,
  testDir: './tests/devices',
  // On a slow macOS runner Appium alone takes 90 s to open the first session, joining has taken 4.5 minutes, and the game
  // through every kind of question another four.
  timeout: 900_000,
  expect: { timeout: 20_000 },
});
