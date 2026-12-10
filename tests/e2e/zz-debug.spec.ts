import { test } from '@playwright/test';
test('debug idb blob and overflow', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => { if (m.type() !== 'log') logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const idb = await page.evaluate(async () => {
    const out: Record<string, string> = {};
    const open = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('zz', 1); r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const attempt = (name: string, value: unknown) => new Promise<void>((res) => {
      try {
        const tx = db.transaction('s', 'readwrite');
        tx.objectStore('s').put({ id: name, value });
        tx.oncomplete = () => { out[name] = 'ok'; res(); };
        tx.onerror = () => { out[name] = `error ${tx.error?.name}: ${tx.error?.message}`; res(); };
        tx.onabort = () => { out[name] = `abort ${tx.error?.name}: ${tx.error?.message}`; res(); };
      } catch (e) { out[name] = `throw ${String(e)}`; res(); }
    });
    await attempt('string', 'x');
    await attempt('arraybuffer', new Uint8Array([1, 2, 3]).buffer);
    await attempt('blob', new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' }));
    await attempt('fileslice', new File([new Uint8Array([1, 2, 3])], 'a.mp3').slice(0, 3, 'audio/mpeg'));
    return out;
  });
  console.log('IDB', JSON.stringify(idb));
  const quiz = { title: 'W'.repeat(70), description: 'D'.repeat(180), language: 'en', questions: [{ id: 'l1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await page.locator('.quiz-card.selected').waitFor();
  const wide = await page.evaluate(() => ({
    vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
    items: Array.from(document.querySelectorAll('body *')).filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).slice(0, 12).map((e) => `${e.tagName.toLowerCase()}.${e.className} cw=${e.clientWidth} sw=${e.scrollWidth} ow=${getComputedStyle(e).overflowWrap} wb=${getComputedStyle(e).wordBreak} disp=${getComputedStyle(e).display}`),
  }));
  console.log('WIDE', JSON.stringify(wide));
  console.log('LOGS', JSON.stringify(logs.slice(0, 10)));
});
