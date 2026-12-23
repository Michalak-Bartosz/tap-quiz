import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';

// TEMPORARY: how safaridriver's taps and typing reach iOS Safari. Removed before merge.
test('probe iOS input', async () => {
  test.skip(process.env.DEVICE !== 'ios');
  const call = async (method: string, path: string, body?: unknown): Promise<any> => {
    const response = await fetch(`http://127.0.0.1:4444${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' } });
    const json = await response.json() as any;
    if (!response.ok) return { error: JSON.stringify(json.value).slice(0, 300) };
    return json.value;
  };
  const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': process.env.IOS_UDID } } });
  const s = `/session/${sessionId}`;
  const run = (script: string, args: unknown[] = []) => call('POST', `${s}/execute/sync`, { script, args });
  mkdirSync('device-shots/probe', { recursive: true });
  const shot = (n: string) => execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', `device-shots/probe/${n}.png`]);
  const reset = async () => {
    await call('POST', `${s}/url`, { url: 'http://127.0.0.1:4177/tap-quiz/' });
    await new Promise((r) => setTimeout(r, 2000));
    await run(`document.body.innerHTML = '<div style="padding:120px 30px"><input id=i style="font-size:20px"><br><br><button id=b style="font-size:24px;padding:20px">Tap me please</button></div>';
      window.log = []; const t0 = performance.now();
      for (const type of ['pointerdown','pointerup','pointercancel','touchstart','touchend','click','contextmenu','focusin','keydown','input','selectionchange'])
        document.addEventListener(type, (e) => window.log.push(type + '@' + Math.round(performance.now() - t0) + (e.target && e.target.id ? ':' + e.target.id : '')), true);`);
  };
  const find = async (css: string) => call('POST', `${s}/element`, { using: 'css selector', value: css });
  const id = (el: any) => el['element-6066-11e4-a52e-4f735466cecf'];
  const rect = (css: string) => run(`const r = document.querySelector('${css}').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];`);
  const touch = async (css: string, pause: number, pointerType = 'touch') => {
    const [x, y] = await rect(css);
    return call('POST', `${s}/actions`, { actions: [{ type: 'pointer', id: `p-${pointerType}`, parameters: { pointerType }, actions: [
      { type: 'pointerMove', duration: 0, origin: 'viewport', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: pause }, { type: 'pointerUp', button: 0 }] }] });
  };
  const keys = (text: string) => call('POST', `${s}/actions`, { actions: [{ type: 'key', id: 'kb', actions: [...text].flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }] });
  const report = async (name: string, result: unknown) => {
    await new Promise((r) => setTimeout(r, 1200));
    console.log(name, JSON.stringify(result), JSON.stringify(await run('return { value: document.querySelector("#i").value, active: document.activeElement.id, selection: String(getSelection()), log: window.log.slice(0, 30) };')));
    shot(name);
  };

  await reset();
  await report('element-click-button', await call('POST', `${s}/element/${id(await find('#b'))}/click`, {}));
  await reset();
  await report('touch-tap-button', await touch('#b', 50));
  await reset();
  await report('mouse-tap-button', await touch('#b', 50, 'mouse'));
  await reset();
  await report('value-only', await call('POST', `${s}/element/${id(await find('#i'))}/value`, { text: 'Zosia' }));
  await reset();
  await touch('#i', 50);
  await report('touch-then-value', await call('POST', `${s}/element/${id(await find('#i'))}/value`, { text: 'Zażółć' }));
  await reset();
  await touch('#i', 50);
  await report('touch-then-keys', await keys('Zażółć'));
  await call('DELETE', s);
});
