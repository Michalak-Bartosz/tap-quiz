import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { _android, expect, type BrowserContext, type Page } from '@playwright/test';

/**
 * A phone browser the specs can drive: Chrome on an Android emulator (Playwright over adb). Elements are addressed by CSS
 * selector and optional text.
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

export const openPhone = androidPhone;
