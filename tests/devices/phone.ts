import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { _android, chromium, expect, type AndroidDevice, type Browser, type Page } from '@playwright/test';

/**
 * A phone browser the specs can drive: Chrome on an Android emulator (Playwright over adb and CDP) or Safari on an iOS simulator
 * (Appium with XCUITest; Playwright cannot drive it). Elements are addressed by CSS selector and optional text, the part
 * both protocols share. Touches and keys go through the phone's own input on both, at the place a finger would use.
 */
export type Phone = {
  open(url: string): Promise<void>;
  reload(): Promise<void>;
  waitFor(selector: string, options?: { text?: string; timeout?: number }): Promise<void>;
  tap(selector: string, text?: string): Promise<void>;
  type(selector: string, value: string): Promise<void>;
  /** A finger drag across an element, from and to fractions of its width. */
  drag(selector: string, from: number, to: number): Promise<void>;
  /** Runs a function body in the page and returns its JSON result. */
  evaluate<T>(body: string): Promise<T>;
  /** Leaves the browser for the home screen and comes back. */
  background(ms: number): Promise<void>;
  /** The whole screen, browser chrome and keyboard included. */
  screenshot(name: string): Promise<void>;
  close(): Promise<void>;
};

const SHOTS = 'device-shots';
const DEVTOOLS_PORT = 9222;
const DEFAULT_TIMEOUT = 20_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const shotPath = (name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  return join(SHOTS, `${name}.png`);
};
const adb = (...args: string[]) => execFileSync('adb', args, { maxBuffer: 32 * 1024 * 1024 });
/** From and to fractions of an element's width, as the steps of one finger stroke. */
const stroke = (from: number, to: number) => Array.from({ length: 9 }, (_, step) => from + ((to - from) * step) / 8);

type Point = { x: number; y: number };
/**
 * Runs in the page: scrolls the element into view and returns where a finger would touch it, as client coordinates, and
 * what is in the way (empty when nothing is).
 */
function touchTarget(element: Element, fractions: number[]): { covered: string; points: Point[] } {
  const view = window.visualViewport!;
  const visible = (box: DOMRect) => box.top >= view.offsetTop && box.bottom <= view.offsetTop + view.height;
  element.scrollIntoView({ block: 'nearest' });
  // The on-screen keyboard of an iPhone lies over the page without shrinking it, so "nearest" can stop underneath it.
  if (!visible(element.getBoundingClientRect())) element.scrollIntoView({ block: 'center' });
  const box = element.getBoundingClientRect();
  const points = fractions.map((fraction) => ({ x: box.x + box.width * fraction, y: box.y + box.height / 2 }));
  const covering = document.elementFromPoint(points[0].x, points[0].y);
  const inView = points[0].y >= view.offsetTop && points[0].y <= view.offsetTop + view.height;
  return { covered: element.contains(covering) && inView ? '' : covering?.outerHTML.slice(0, 120) ?? 'off screen', points };
}

/**
 * Runs before the app on either side: notes what each WebRTC connection offered, was offered and became, for the report of
 * a join that fails.
 */
export function recordRoutes(): void {
  const routes: string[] = [];
  (window as unknown as { routes: string[] }).routes = routes;
  let count = 0;
  window.RTCPeerConnection = class extends RTCPeerConnection {
    constructor(configuration?: RTCConfiguration) {
      super(configuration);
      const id = ++count;
      const note = (what: string) => { routes.push(`${Math.round(performance.now())} #${id} ${what}`); };
      this.addEventListener('icecandidate', ({ candidate }) => note(`own ${candidate?.candidate ?? 'done'}`));
      this.addEventListener('icecandidateerror', (event) => note(`error ${(event as RTCPeerConnectionIceErrorEvent).errorCode} ${(event as RTCPeerConnectionIceErrorEvent).url}`));
      this.addEventListener('iceconnectionstatechange', () => note(`ice ${this.iceConnectionState}`));
      const add = this.addIceCandidate.bind(this);
      this.addIceCandidate = (candidate?: RTCIceCandidateInit | null) => { note(`their ${candidate?.candidate}`); return add(candidate ?? undefined); };
      const describe = this.setRemoteDescription.bind(this);
      this.setRemoteDescription = (description: RTCSessionDescriptionInit) => {
        note(`their ${description.type} ${description.sdp?.match(/^a=candidate:.*$/gm)?.join(' | ') ?? 'without candidates'}`);
        return describe(description);
      };
    }
  };
}

/**
 * Starts Chrome afresh and attaches without Playwright's overrides: its own launch keeps every page "focused", so a page
 * would never learn that the phone went to the home screen.
 */
async function openChrome(device: AndroidDevice): Promise<Browser> {
  await device.shell('am force-stop com.android.chrome');
  // The switches of Playwright's own launch that do not touch how a page lives in the background: no first-run screens,
  // no updates or field trials in the middle of a game, and no "Translate this page?" sheet.
  const switches = '--disable-fre --no-first-run --no-default-browser-check --disable-field-trial-config --disable-background-networking --disable-component-update --disable-default-apps --disable-extensions --disable-features=Translate,OptimizationHints,MediaRouter,NetworkTimeServiceQuerying';
  await device.shell(`echo 'chrome ${switches}' > /data/local/tmp/chrome-command-line`);
  await device.shell('am start -a android.intent.action.VIEW -d about:blank com.android.chrome');
  adb('forward', `tcp:${DEVTOOLS_PORT}`, 'localabstract:chrome_devtools_remote');
  let last: unknown;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${DEVTOOLS_PORT}`, { noDefaults: true });
    } catch (error) { last = error; }
    await sleep(500);
  }
  throw new Error(`Chrome on the emulator did not answer: ${last}`);
}

async function androidPhone(ports: number[]): Promise<Phone> {
  // The emulator reaches the servers on this machine as its own localhost, which keeps the page a secure context.
  for (const port of ports) adb('reverse', `tcp:${port}`, `tcp:${port}`);
  const [device] = await _android.devices();
  if (!device) throw new Error('No Android device: start an emulator first');
  const browser = await openChrome(device);
  const context = browser.contexts()[0];
  await context.addInitScript(recordRoutes);
  const page: Page = context.pages()[0] ?? await context.newPage();
  const find = (selector: string, text?: string) => page.locator(selector, text ? { hasText: text } : {}).first();
  /**
   * Touches go through CDP at coordinates read from the page. Playwright's own tap misses on Android Chrome while the
   * on-screen keyboard shifts the visual viewport, which is what a finger would not do.
   */
  const touch = async (selector: string, text: string | undefined, path: number[]) => {
    const target = find(selector, text);
    await expect(target).toBeEnabled();
    let points: Point[] = [];
    await expect.poll(async () => {
      const hit = await target.evaluate(touchTarget, path);
      const offset = await page.evaluate(() => ({ x: window.visualViewport!.offsetLeft, y: window.visualViewport!.offsetTop }));
      points = hit.points.map((point) => ({ x: point.x - offset.x, y: point.y - offset.y }));
      return hit.covered;
    }, { message: `${selector} can be touched` }).toBe('');
    const session = await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
    for (const point of points.slice(1)) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  };
  return {
    open: async (url) => { await page.goto(url); },
    reload: async () => { await page.reload(); },
    waitFor: async (selector, { text, timeout = DEFAULT_TIMEOUT } = {}) => { await find(selector, text).waitFor({ timeout }); },
    tap: (selector, text) => touch(selector, text, [0.5]),
    type: async (selector, value) => {
      await touch(selector, undefined, [0.5]);
      await find(selector).pressSequentially(value);
    },
    drag: (selector, from, to) => touch(selector, undefined, stroke(from, to)),
    evaluate: <T>(body: string) => page.evaluate(`(() => { ${body} })()`) as Promise<T>,
    background: async (ms) => {
      adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
      await sleep(ms);
      adb('shell', 'am', 'start', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main');
      await sleep(1_000);
    },
    screenshot: async (name) => {
      await sleep(1_000);
      await device.screenshot({ path: shotPath(name) });
    },
    close: async () => { await browser.close(); await device.close(); },
  };
}

const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';
type ElementRef = Record<typeof ELEMENT_KEY, string>;
type Calibration = { offsetX: number; offsetY: number; pixelRatioX: number; pixelRatioY: number };

/**
 * Appium's own context for the web page reads and finds; its native context does what a finger does: touches, keys from
 * the on-screen keyboard and leaving for the home screen (see scripts/devices/ios-simulator.sh).
 */
async function iosPhone(): Promise<Phone> {
  const server = process.env.APPIUM_URL ?? 'http://127.0.0.1:4723';
  const udid = process.env.IOS_UDID ?? 'booted';
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${server}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const { value } = await response.json() as { value: unknown };
    if (!response.ok) throw new Error(`Appium ${method} ${path}: ${JSON.stringify(value)}`);
    return value as T;
  };
  const { sessionId } = await call<{ sessionId: string }>('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        platformName: 'iOS',
        browserName: 'Safari',
        'appium:automationName': 'XCUITest',
        'appium:udid': udid,
        ...(process.env.WDA_APP ? { 'appium:usePreinstalledWDA': true, 'appium:prebuiltWDAPath': process.env.WDA_APP } : {}),
        // With a hardware keyboard attached the on-screen one stays away.
        'appium:connectHardwareKeyboard': false,
        'appium:wdaLaunchTimeout': 180_000,
        'appium:webviewConnectTimeout': 30_000,
        'appium:newCommandTimeout': 300,
      },
    },
  });
  const session = `/session/${sessionId}`;
  const run = <T>(script: string, args: unknown[] = []) => call<T>('POST', `${session}/execute/sync`, { script, args });
  const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args]);
  const webContext = await call<string>('GET', `${session}/context`);
  const inNative = async <T>(action: () => Promise<T>) => {
    await call('POST', `${session}/context`, { name: 'NATIVE_APP' });
    try {
      return await action();
    } finally {
      await call('POST', `${session}/context`, { name: webContext });
    }
  };
  /** Repeats until the step returns something; an error, as from a page that is loading, just means another round. */
  const until = async <T>(what: string, step: () => Promise<T | null | undefined | false>, timeout = DEFAULT_TIMEOUT): Promise<T> => {
    const deadline = Date.now() + timeout;
    let last: unknown = '';
    while (Date.now() < deadline) {
      try {
        const result = await step();
        if (result) return result;
      } catch (error) { last = error; }
      await sleep(250);
    }
    throw new Error(`Not found on the iPhone: ${what} ${last}`);
  };
  /** The first visible match, waiting for it; an enabled one when it is about to be touched. */
  const find = (selector: string, { text = '', enabled = false, timeout = DEFAULT_TIMEOUT } = {}) => until(`${selector} ${text}`, () => run<ElementRef | null>(
    'const [selector, text, enabled] = arguments; return [...document.querySelectorAll(selector)].find((el) => el.textContent.includes(text) && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden" && !(enabled && (el.disabled || el.getAttribute("aria-disabled") === "true"))) ?? null;',
    [selector, text, enabled],
  ), timeout);

  const touch = async (selector: string, text: string | undefined, path: number[]) => {
    const element = await find(selector, { text, enabled: true });
    // Fitted anew for every touch: Safari's toolbars and the keyboard move the page on the screen.
    const to = await run<Calibration>('mobile: calibrateWebToRealCoordinatesTranslation');
    const points = await until(`a way to touch ${selector}`, async () => {
      const hit = await run<ReturnType<typeof touchTarget>>(`return (${touchTarget})(arguments[0], arguments[1]);`, [element, path]);
      return hit.covered ? Promise.reject(new Error(`covered by ${hit.covered}`)) : hit.points;
    });
    const [first, ...rest] = points.map((point) => ({ x: Math.round(to.offsetX + point.x * to.pixelRatioX), y: Math.round(to.offsetY + point.y * to.pixelRatioY) }));
    const move = (point: Point, duration: number) => ({ type: 'pointerMove', duration, origin: 'viewport', ...point });
    await inNative(() => call('POST', `${session}/actions`, {
      actions: [{
        type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' },
        actions: [move(first, 0), { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 80 }, ...rest.map((point) => move(point, 60)), { type: 'pointerUp', button: 0 }],
      }],
    }));
  };

  return {
    open: async (url) => { await call('POST', `${session}/url`, { url }); },
    reload: async () => { await call('POST', `${session}/refresh`, {}); },
    waitFor: async (selector, { text, timeout } = {}) => { await find(selector, { text, timeout }); },
    tap: (selector, text) => touch(selector, text, [0.5]),
    type: async (selector, value) => {
      await touch(selector, undefined, [0.5]);
      await inNative(async () => {
        await until('the on-screen keyboard', () => call('POST', `${session}/element`, { using: 'class name', value: 'XCUIElementTypeKeyboard' }));
        await call('POST', `${session}/keys`, { value: [...value] });
      });
    },
    drag: (selector, from, to) => touch(selector, undefined, stroke(from, to)),
    evaluate: <T>(body: string) => run<T>(body),
    background: async (ms) => {
      await inNative(() => run('mobile: backgroundApp', [{ seconds: ms / 1000 }]));
      await sleep(1_000);
    },
    screenshot: async (name) => {
      await sleep(1_000);
      simctl('io', udid, 'screenshot', shotPath(name));
    },
    close: async () => { await call('DELETE', session); },
  };
}

export const openPhone = (ports: number[]): Promise<Phone> => (process.env.DEVICE === 'ios' ? iosPhone() : androidPhone(ports));
