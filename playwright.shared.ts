/**
 * What every browser suite shares: the servers and how a failure is recorded.
 *
 * The specs run against production builds, not the dev server. A build is ready in seconds and a page is a handful of requests; the
 * dev server compiles on the first visit and sends hundreds of modules to every fresh browser context, which kept a 4-core CI runner
 * so busy that single clicks took 2 to 15 s on WebKit and whole games ran out of time.
 */
const HOST = '127.0.0.1';
const url = (port: number) => `http://${HOST}:${port}/tap-quiz/`;

const server = (outDir: string, port: number, env: Record<string, string> = {}) => ({
  command: `npx vite build --logLevel warn --outDir ${outDir} && npx vite preview --outDir ${outDir} --host ${HOST} --port ${port} --strictPort`,
  env,
  url: url(port),
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
});

/** The app as it ships. The `pwa` specs use its service worker; every other project blocks service workers. */
export const APP_URL = url(4174);
export const appServer = server('dist', 4174);

/** The app with `trystero` replaced by an in-browser stub (tests/e2e/mocks/trystero.ts), for specs that need a working Room. */
export const MOCK_URL = url(4175);
export const mockServer = server('dist-e2e-mock', 4175, { TAPQUIZ_E2E_MOCK_TRANSPORT: 'true', VITE_HOST_DISCOVERY_TIMEOUT_MS: '1500', VITE_E2E_GET_READY: 'off' });

/** A loaded CI runner needs longer than Playwright's 5 s for what takes a round trip between two pages or a lazy chunk. */
export const expectOptions = { timeout: 10_000 };

/**
 * The trace keeps actions, DOM snapshots and network, and a screenshot is taken at the failure. The film strip is left out: it
 * records every page of every passing test and slowed the software-rendered browsers down more than anything else in a trace.
 */
export const recording = {
  trace: { mode: 'retain-on-failure', screenshots: false, snapshots: true, sources: true },
  screenshot: 'only-on-failure',
} as const;
