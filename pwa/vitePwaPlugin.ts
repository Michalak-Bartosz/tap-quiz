import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const SW_FILE = 'sw.js';

/** Lists every file under `dir` as a POSIX-style path relative to it, sorted for a stable output. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** Fills the service worker template for a build: precache URLs (under `base`) and a content-derived version. */
export function renderServiceWorker(template: string, base: string, files: Array<{ path: string; content: Buffer | string }>): string {
  const precache = files.filter((file) => file.path !== SW_FILE && !file.path.endsWith('.map'));
  const hash = createHash('sha256');
  for (const file of precache) hash.update(file.path).update(file.content);
  const urls = ['', ...precache.map((file) => file.path)].map((path) => (path === 'index.html' ? '' : base + path)).map((url) => url || base);
  return template
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__PRECACHE_URLS__', JSON.stringify([...new Set(urls)]))
    .replace('__SHELL_URL__', base);
}

/** Emits dist/sw.js after the build, with the precache list derived from the final output directory. */
export function tapquizPwa(templatePath: string): Plugin {
  let base = '/';
  let outDir = 'dist';
  return {
    name: 'tapquiz-pwa',
    apply: 'build',
    configResolved(config) {
      base = config.base.endsWith('/') ? config.base : `${config.base}/`;
      outDir = config.build.outDir;
    },
    writeBundle() {
      const files = listFiles(outDir).map((path) => ({ path, content: readFileSync(join(outDir, path)) }));
      writeFileSync(join(outDir, SW_FILE), renderServiceWorker(readFileSync(templatePath, 'utf8'), base, files));
    },
  };
}
