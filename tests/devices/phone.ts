import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A phone browser the specs can drive: Chrome on an Android emulator (DevTools over adb) or Safari on an iOS simulator
 * (Appium with XCUITest). Elements are addressed by CSS selector and optional text. Touches go through the phone's own
 * input, at the place a finger would use.
 *
 * Playwright drives neither: it has no iOS Safari, and on Android it keeps every page "focused", so the page would never
 * learn that the phone went to the home screen.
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

type Point = { x: number; y: number };
/** Where to touch: client coordinates of the page, and how far what is seen is shifted against it. */
type Aim = { points: Point[]; view: Point };
/** What differs between the two systems; `openPhone` builds the rest on top. */
type Driver = {
  open(url: string): Promise<void>;
  reload(): Promise<void>;
  /** Runs a function body in the page; `args` arrive as `arguments`. */
  run<T>(body: string, args?: unknown[]): Promise<T>;
  /** One finger stroke through the points that `measure` reads. */
  finger(measure: () => Promise<Aim>): Promise<void>;
  /** Types into the field the finger has just focused. */
  keys(value: string): Promise<void>;
  background(ms: number): Promise<void>;
  screenshot(path: string): void;
  close(): Promise<void>;
};

const SHOTS = 'device-shots';
const DEFAULT_TIMEOUT = 20_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Repeats until the step returns something; an error, as from a page that is loading, just means another round. */
async function until<T>(what: string, step: () => Promise<T | null | undefined | false>, timeout = DEFAULT_TIMEOUT): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: unknown = '';
  while (Date.now() < deadline) {
    try {
      const result = await step();
      if (result) return result;
    } catch (error) { last = error; }
    await sleep(250);
  }
  throw new Error(`Not found on the phone: ${what} ${last}`);
}

/**
 * Runs in the page. The first visible element matching the selector and text, or null. With `fractions` of its width it
 * must be enabled, is scrolled into view, and comes with where a finger would touch it and what is in the way (empty when
 * nothing is).
 */
function probe(selector: string, text: string, fractions: number[] | null): (Aim & { covered: string }) | null {
  const element = [...document.querySelectorAll(selector)].find((el) => el.textContent!.includes(text) && el.getClientRects().length
    && getComputedStyle(el).visibility !== 'hidden' && !(fractions && (el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true')));
  if (!element) return null;
  const view = window.visualViewport!;
  if (!fractions) return { covered: '', points: [], view: { x: 0, y: 0 } };
  const visible = (box: DOMRect) => box.top >= view.offsetTop && box.bottom <= view.offsetTop + view.height;
  element.scrollIntoView({ block: 'nearest' });
  // The on-screen keyboard of an iPhone lies over the page without shrinking it, so "nearest" can stop underneath it.
  if (!visible(element.getBoundingClientRect())) element.scrollIntoView({ block: 'center' });
  const box = element.getBoundingClientRect();
  const points = fractions.map((fraction) => ({ x: box.x + box.width * fraction, y: box.y + box.height / 2 }));
  const covering = document.elementFromPoint(points[0].x, points[0].y);
  // Only the bottom edge is checked: iOS with its keyboard up has reported a panned view below a point that was on screen.
  const reachable = points[0].y >= 0 && points[0].y <= view.offsetTop + view.height;
  const shift = { x: view.offsetLeft, y: view.offsetTop };
  if (element.contains(covering) && reachable) return { covered: '', points, view: shift };
  const where = `at ${Math.round(points[0].y)}, view ${Math.round(view.offsetTop)}+${Math.round(view.height)} of ${window.innerHeight}`;
  return { covered: `${covering?.outerHTML.slice(0, 80) ?? 'nothing'} ${where}`, points, view: shift };
}

/**
 * Runs before the app on either side: notes what each WebRTC connection offered, was offered and became, and what became
 * of each touch, for the report of a join that fails.
 */
export function recordRoutes(): void {
  const routes: string[] = [];
  (window as unknown as { routes: string[] }).routes = routes;
  for (const type of ['pointerdown', 'pointercancel', 'contextmenu', 'click']) {
    addEventListener(type, (event) => routes.push(`${Math.round(performance.now())} ${type} on ${(event.target as Element).tagName}`), true);
  }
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

const adb = (...args: string[]) => execFileSync('adb', args, { maxBuffer: 32 * 1024 * 1024 });
const DEVTOOLS = '127.0.0.1:9222';

/** One DevTools connection to a page. */
async function devTools(url: string) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error(`No DevTools at ${url}`)); });
  let last = 0;
  const waiting = new Map<number | string, (message: { result?: unknown; error?: { message: string } }) => void>();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data));
    const key = message.id ?? message.method;
    waiting.get(key)?.(message);
    waiting.delete(key);
  };
  return {
    send: <T>(method: string, params: object = {}) => new Promise<T>((resolve, reject) => {
      waiting.set(++last, ({ result, error }) => { if (error) reject(new Error(`${method}: ${error.message}`)); else resolve(result as T); });
      socket.send(JSON.stringify({ id: last, method, params }));
    }),
    next: (event: string) => new Promise((resolve) => { waiting.set(event, resolve); }),
    close: () => socket.close(),
  };
}

async function androidPhone(ports: number[]): Promise<Driver> {
  // The emulator reaches the servers on this machine as its own localhost, which keeps the page a secure context.
  for (const port of ports) adb('reverse', `tcp:${port}`, `tcp:${port}`);
  adb('shell', 'am force-stop com.android.chrome');
  // The quiet switches of an automated browser: no first-run screens, no updates or field trials in the middle of a
  // game, and no "Translate this page?" sheet over a page in a language other than the system's.
  const switches = '--disable-fre --no-first-run --no-default-browser-check --disable-field-trial-config --disable-background-networking --disable-component-update --disable-default-apps --disable-extensions --disable-features=Translate,OptimizationHints,MediaRouter,NetworkTimeServiceQuerying --remote-allow-origins=*';
  adb('shell', `echo 'chrome ${switches}' > /data/local/tmp/chrome-command-line`);
  adb('shell', 'am start -a android.intent.action.VIEW -d about:blank com.android.chrome');
  adb('forward', `tcp:${DEVTOOLS.split(':')[1]}`, 'localabstract:chrome_devtools_remote');
  const target = await until('Chrome on the emulator', async () => {
    const targets = await (await fetch(`http://${DEVTOOLS}/json/list`)).json() as { id: string; type: string; url: string; webSocketDebuggerUrl: string }[];
    return targets.find((each) => each.type === 'page' && each.url === 'about:blank');
  }, 30_000);
  const page = await devTools(target.webSocketDebuggerUrl);
  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${recordRoutes})()` });
  const run = async <T>(body: string, args: unknown[] = []) => {
    const { result, exceptionDetails } = await page.send<{ result: { value: unknown }; exceptionDetails?: { exception?: { description?: string } } }>(
      'Runtime.evaluate', { expression: `(function () { ${body} }).apply(null, ${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'The script failed on the phone');
    return result.value as T;
  };
  const load = async (method: string, params?: object) => {
    const loaded = page.next('Page.loadEventFired');
    await page.send(method, params);
    await loaded;
  };
  return {
    open: (url) => load('Page.navigate', { url }),
    reload: () => load('Page.reload'),
    run,
    finger: async (measure) => {
      // Touches are placed on what is seen, which the on-screen keyboard shifts against the page.
      const { points, view } = await measure();
      const [first, ...rest] = points.map((point) => ({ x: point.x - view.x, y: point.y - view.y }));
      const touch = (type: string, touchPoints: Point[]) => page.send('Input.dispatchTouchEvent', { type, touchPoints });
      // A tap is sent without waiting in between: a busy emulator answers slowly, and a finger held down that long is a long
      // press, which clicks nothing. A drag waits for each step: moves all at once are a flick, and the fling after it
      // swallows the next tap.
      if (!rest.length) {
        await Promise.all([touch('touchStart', [first]), touch('touchEnd', [])]);
        return;
      }
      await touch('touchStart', [first]);
      for (const point of rest) await touch('touchMove', [point]);
      await touch('touchEnd', []);
    },
    keys: async (value) => {
      for (const text of value) await page.send('Input.insertText', { text });
    },
    background: async (ms) => {
      adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
      await sleep(ms);
      adb('shell', 'am', 'start', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-n', 'com.android.chrome/com.google.android.apps.chrome.Main');
    },
    screenshot: (path) => writeFileSync(path, adb('exec-out', 'screencap', '-p')),
    close: async () => {
      page.close();
      await fetch(`http://${DEVTOOLS}/json/close/${target.id}`);
    },
  };
}

type Calibration = { offsetX: number; offsetY: number; pixelRatioX: number; pixelRatioY: number };

/**
 * Appium's own context for the web page reads and finds; its native context does what a finger does: touches, keys from
 * the on-screen keyboard and leaving for the home screen (see scripts/devices/ios-simulator.sh).
 */
async function iosPhone(): Promise<Driver> {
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
        // The simulator was booted without its window; left to itself Appium restarts it to show one, and runs out of time.
        'appium:isHeadless': true,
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
  const webContext = await call<string>('GET', `${session}/context`);
  const inNative = async <T>(action: () => Promise<T>) => {
    await call('POST', `${session}/context`, { name: 'NATIVE_APP' });
    try {
      return await action();
    } finally {
      await call('POST', `${session}/context`, { name: webContext });
    }
  };

  return {
    open: async (url) => { await call('POST', `${session}/url`, { url }); },
    reload: async () => { await call('POST', `${session}/refresh`, {}); },
    run,
    finger: async (measure) => {
      // Fitted anew for every stroke: Safari's toolbars and the keyboard move the page on the screen.
      // The driver's own two test taps are now and then not seen yet; it is asked again. One failing call alone takes
      // over 20 s, so the usual wait would be spent before the second.
      const to = await until('how the page lies on the screen', () => run<Calibration>('mobile: calibrateWebToRealCoordinatesTranslation'), 90_000);
      const [first, ...rest] = (await measure()).points.map((point) => ({ x: Math.round(to.offsetX + point.x * to.pixelRatioX), y: Math.round(to.offsetY + point.y * to.pixelRatioY) }));
      const move = (point: Point, duration: number) => ({ type: 'pointerMove', duration, origin: 'viewport', ...point });
      await inNative(() => call('POST', `${session}/actions`, {
        actions: [{
          type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' },
          actions: [move(first, 0), { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 80 }, ...rest.map((point) => move(point, 60)), { type: 'pointerUp', button: 0 }],
        }],
      }));
    },
    keys: (value) => inNative(async () => {
      await until('the on-screen keyboard', () => call('POST', `${session}/element`, { using: 'class name', value: 'XCUIElementTypeKeyboard' }));
      await call('POST', `${session}/keys`, { value: [...value] });
    }),
    background: async (ms) => { await inNative(() => run('mobile: backgroundApp', [{ seconds: ms / 1000 }])); },
    screenshot: (path) => { execFileSync('xcrun', ['simctl', 'io', udid, 'screenshot', path]); },
    close: async () => { await call('DELETE', session); },
  };
}

export async function openPhone(ports: number[]): Promise<Phone> {
  const driver = await (process.env.DEVICE === 'ios' ? iosPhone() : androidPhone(ports));
  const look = (selector: string, text: string, fractions: number[] | null) => driver.run<ReturnType<typeof probe>>(`return (${probe}).apply(null, arguments);`, [selector, text, fractions]);
  const touch = (selector: string, text: string, fractions: number[]) => driver.finger(() => {
    let before = '';
    return until(`a way to touch ${selector} ${text}`, async () => {
      const hit = await look(selector, text, fractions);
      if (hit?.covered) throw new Error(`covered by ${hit.covered}`);
      // A target still sliding in, or a page still moving under a keyboard that opens, is elsewhere by the time the finger
      // lands: two looks a moment apart must agree.
      const now = JSON.stringify(hit && [...hit.points, hit.view].map(({ x, y }) => [Math.round(x), Math.round(y)]));
      const still = now === before;
      before = now;
      return still && hit;
    });
  });
  return {
    open: driver.open,
    // Safari answers before the old page is gone, and what is found on it then vanishes under the test.
    reload: async () => {
      await driver.run('window.beforeReload = true;');
      await driver.reload();
      await until('the reloaded page', () => driver.run<boolean>('return !window.beforeReload && document.readyState === "complete";'));
    },
    // Shown is enough here; a disabled control may be exactly what is waited for.
    waitFor: async (selector, { text = '', timeout } = {}) => { await until(`${selector} ${text}`, () => look(selector, text, null), timeout); },
    tap: (selector, text = '') => touch(selector, text, [0.5]),
    type: async (selector, value) => {
      await touch(selector, '', [0.5]);
      // A busy emulator acts on the tap after the keys have been sent, and they are lost on whatever had the focus before.
      await until(`the focus in ${selector}`, () => driver.run<boolean>(`return document.activeElement?.matches(${JSON.stringify(selector)}) === true;`));
      await driver.keys(value);
    },
    drag: (selector, from, to) => touch(selector, '', Array.from({ length: 9 }, (_, step) => from + ((to - from) * step) / 8)),
    evaluate: <T>(body: string) => driver.run<T>(body),
    background: async (ms) => {
      await driver.background(ms);
      await sleep(1_000);
    },
    screenshot: async (name) => {
      // A slow emulator or simulator can still be fading a screen in a second after it is there, and the picture comes out
      // blank: CSS animations that end soon are waited out first (not the question's time bar or what loops for ever, and
      // not transitions, which a running clock restarts every second).
      await until(`${name} to stop moving`, () => driver.run<boolean>('return document.getAnimations().every((a) => !a.animationName || a.playState !== "running" || a.effect.getComputedTiming().endTime > 5000);'), 10_000)
        .catch((error: unknown) => console.log(String(error)));
      await sleep(1_000);
      mkdirSync(SHOTS, { recursive: true });
      driver.screenshot(join(SHOTS, `${name}.png`));
    },
    close: driver.close,
  };
}
