import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { _android, expect, type BrowserContext, type Page } from '@playwright/test';

/**
 * A phone browser the specs can drive: Chrome on an Android emulator (Playwright over adb) or Safari on an iOS simulator
 * (safaridriver over WebDriver; Playwright cannot drive it). Elements are addressed by CSS selector and optional text, the
 * part both protocols share.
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
const DEFAULT_TIMEOUT = 20_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const shotPath = (name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  return join(SHOTS, `${name}.png`);
};
const adb = (...args: string[]) => execFileSync('adb', args, { maxBuffer: 32 * 1024 * 1024 });

async function androidPhone(ports: number[]): Promise<Phone> {
  // The emulator reaches the servers on this machine as its own localhost, which keeps the page a secure context.
  for (const port of ports) adb('reverse', `tcp:${port}`, `tcp:${port}`);
  const [device] = await _android.devices();
  if (!device) throw new Error('No Android device: start an emulator first');
  await device.shell('am force-stop com.android.chrome');
  // No "Translate this page?" sheet over a page in a language other than the system's.
  const context: BrowserContext = await device.launchBrowser({ hasTouch: true, viewport: null, args: ['--disable-features=Translate'] });
  const page: Page = context.pages()[0] ?? await context.newPage();
  const find = (selector: string, text?: string) => page.locator(selector, text ? { hasText: text } : {}).first();
  /**
   * Touches go through CDP at coordinates read from the page. Playwright's own tap misses on Android Chrome while the
   * on-screen keyboard shifts the visual viewport, which is what a finger would not do.
   */
  const touch = async (selector: string, text: string | undefined, path: number[]) => {
    const target = find(selector, text);
    await expect(target).toBeEnabled();
    let points: { x: number; y: number }[] = [];
    await expect.poll(async () => {
      const hit = await target.evaluate((element, fractions) => {
        element.scrollIntoView({ block: 'nearest' });
        const box = element.getBoundingClientRect();
        const view = window.visualViewport!;
        const covering = document.elementFromPoint(box.x + box.width * fractions[0], box.y + box.height / 2);
        return {
          covered: element.contains(covering) ? '' : covering?.outerHTML.slice(0, 120) ?? 'off screen',
          points: fractions.map((fraction) => ({ x: box.x + box.width * fraction - view.offsetLeft, y: box.y + box.height / 2 - view.offsetTop })),
        };
      }, path);
      points = hit.points;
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
    drag: (selector, from, to) => touch(selector, undefined, Array.from({ length: 9 }, (_, step) => from + ((to - from) * step) / 8)),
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
    close: async () => { await context.close(); await device.close(); },
  };
}

const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';

/**
 * safaridriver's own taps and keys do not work on a simulator (iOS 18 and 26: a touch without its end, keys without
 * input), so the page is driven by script: `click()` and the native value setter. What this leaves to Android is real
 * touch and the on-screen keyboard; Safari's layout, toolbars, WebRTC and backgrounding are real.
 */
async function iosPhone(): Promise<Phone> {
  const server = process.env.WEBDRIVER_URL ?? 'http://127.0.0.1:4444';
  const udid = process.env.IOS_UDID ?? 'booted';
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${server}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const { value } = await response.json() as { value: unknown };
    if (!response.ok) throw new Error(`WebDriver ${method} ${path}: ${JSON.stringify(value)}`);
    return value as T;
  };
  const { sessionId } = await call<{ sessionId: string }>('POST', '/session', {
    capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, ...(udid === 'booted' ? {} : { 'safari:deviceUDID': udid }) } },
  });
  const session = `/session/${sessionId}`;
  const run = <T>(script: string, args: unknown[] = []) => call<T>('POST', `${session}/execute/sync`, { script, args });
  const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args]);

  /** The first visible and enabled match, waiting for it; a page that is loading just means another round. */
  const find = async (selector: string, text = '', timeout = DEFAULT_TIMEOUT): Promise<Record<string, string>> => {
    const deadline = Date.now() + timeout;
    let last: unknown;
    while (Date.now() < deadline) {
      try {
        const element = await run<Record<string, string> | null>(
          'const [selector, text] = arguments; return [...document.querySelectorAll(selector)].find((el) => el.textContent.includes(text) && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden" && !el.disabled && el.getAttribute("aria-disabled") !== "true") ?? null;',
          [selector, text],
        );
        if (element?.[ELEMENT_KEY]) return element;
      } catch (error) { last = error; }
      await sleep(250);
    }
    throw new Error(`Not found on the iPhone: ${selector} ${text} ${last ?? ''}`);
  };
  /** Sets an input's value the way typing or sliding would be seen by the page. */
  const setValue = (element: Record<string, string>, script: string, value: unknown) => run(
    `const [el, value] = arguments; el.scrollIntoView({ block: 'nearest' }); el.focus(); ${script} el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));`,
    [element, value],
  );
  const NATIVE_SET = 'Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(';

  return {
    open: async (url) => { await call('POST', `${session}/url`, { url }); },
    reload: async () => { await call('POST', `${session}/refresh`, {}); },
    waitFor: async (selector, { text, timeout } = {}) => {
      // Shown is enough here; a disabled control may be exactly what is waited for.
      const deadline = Date.now() + (timeout ?? DEFAULT_TIMEOUT);
      while (Date.now() < deadline) {
        const shown = await run<boolean>('const [selector, text] = arguments; return [...document.querySelectorAll(selector)].some((el) => el.textContent.includes(text) && el.getClientRects().length);', [selector, text ?? '']).catch(() => false);
        if (shown) return;
        await sleep(250);
      }
      throw new Error(`Not found on the iPhone: ${selector} ${text ?? ''}`);
    },
    tap: async (selector, text) => { await run('arguments[0].scrollIntoView({ block: "nearest" }); arguments[0].click();', [await find(selector, text)]); },
    type: async (selector, value) => { await setValue(await find(selector), `${NATIVE_SET}value));`, value); },
    drag: async (selector, _from, to) => {
      await setValue(await find(selector), `${NATIVE_SET}Math.round(Number(el.min) + (Number(el.max) - Number(el.min)) * value)));`, to);
    },
    evaluate: <T>(body: string) => run<T>(body),
    background: async (ms) => {
      simctl('launch', udid, 'com.apple.Preferences');
      await sleep(ms);
      simctl('launch', udid, 'com.apple.mobilesafari');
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
