import { defineConfig } from '@playwright/test';
import webrtc from './playwright.webrtc.config';

/**
 * Games with a phone browser in a real mobile OS, Chrome on an Android emulator, with the Host in desktop Chromium on the
 * same machine. Signalling, the build and WebRTC are those of the webrtc suite.
 * The emulator has to be running already; see .github/workflows/devices.yml.
 */
export default defineConfig({
  ...webrtc,
  testDir: './tests/devices',
  timeout: 300_000,
  expect: { timeout: 20_000 },
});
