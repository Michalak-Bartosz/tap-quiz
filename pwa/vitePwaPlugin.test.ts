import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderServiceWorker } from './vitePwaPlugin';

const template = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8');
const files = [
  { path: 'index.html', content: '<html>' },
  { path: 'assets/index-abc.js', content: 'a' },
  { path: 'assets/index-abc.js.map', content: 'm' },
  { path: 'manifest.webmanifest', content: '{}' },
  { path: 'sw.js', content: 'old' },
];

describe('renderServiceWorker', () => {
  const sw = renderServiceWorker(template, '/tap-quiz/', files);
  const urls = JSON.parse(/const PRECACHE_URLS = (\[.*?\]);/s.exec(sw)![1]);

  it('precaches the shell and bundled assets under the base path, without maps or itself', () => {
    expect(urls).toEqual(['/tap-quiz/', '/tap-quiz/assets/index-abc.js', '/tap-quiz/manifest.webmanifest']);
    expect(sw).toContain("const SHELL_URL = '/tap-quiz/';");
    expect(sw).not.toMatch(/__[A-Z_]+__/);
  });

  it('derives the version from content so a changed bundle yields a new cache', () => {
    const changed = renderServiceWorker(template, '/tap-quiz/', files.map((f) => (f.path === 'assets/index-abc.js' ? { ...f, content: 'b' } : f)));
    expect(changed).not.toBe(sw);
    expect(renderServiceWorker(template, '/tap-quiz/', files)).toBe(sw);
  });
});

describe('manifest', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  it('is installable and relative to the deployment base', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    const purposes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`);
    expect(purposes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of manifest.icons) expect(icon.src.startsWith('/')).toBe(false);
  });
});

describe('service worker and documentation', () => {
  it('does not answer /docs/ or plain-text navigations with the app shell', () => {
    const sw = renderServiceWorker(template, '/tap-quiz/', files);
    expect(sw).toContain("const DOCS_PREFIX = SHELL_URL + 'docs/';");
    expect(sw).toMatch(/url\.pathname\.startsWith\(DOCS_PREFIX\)/);
  });
});

describe('index.html and CSP', () => {
  it('has no inline scripts (the production CSP forbids them)', async () => {
    const { readFileSync } = await import('node:fs');
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });
});

describe('first paint helpers', () => {
  it('theme-init.js applies the saved language before React renders', () => {
    const script = readFileSync(new URL('../public/theme-init.js', import.meta.url), 'utf8');
    expect(script).toContain('documentElement.lang = settings.locale');
  });

  it('declares the manifest language and a no-JavaScript message', () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
    expect(manifest.lang).toBe('en');
    expect(readFileSync(new URL('../index.html', import.meta.url), 'utf8')).toContain('<noscript>');
  });

  it('usePwa removes its visibilitychange listener on cleanup', () => {
    const source = readFileSync(new URL('../src/pwa/usePwa.ts', import.meta.url), 'utf8');
    expect(source).toContain("removeEventListener('visibilitychange'");
  });
});
