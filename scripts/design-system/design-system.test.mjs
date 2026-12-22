import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const read = (file) => readFileSync(`${repo}/${file}`, 'utf8');
const list = (dir) => readdirSync(`${repo}/${dir}`, { recursive: true }).map((file) => `${dir}/${String(file).replace(/\\/g, '/')}`);

describe('design system', () => {
  it('matches the app sources (run node scripts/design-system/build.mjs after changing them)', () => {
    expect(() => execFileSync(process.execPath, ['scripts/design-system/build.mjs', '--check'], { cwd: repo, stdio: 'pipe' })).not.toThrow();
  }, 30_000);

  // The previews are hand-written markup, which a rebuild cannot check: catch classes the app no longer has.
  it('previews use only class names that the app still has', () => {
    const app = list('src').filter((file) => /\.(css|tsx?)$/.test(file) && !/\.test\./.test(file)).map(read).join('\n');
    const known = new Set(app.match(/[a-zA-Z_][\w-]*/g));
    // Names the app composes at run time, e.g. `option-${letter}`.
    const composed = [...app.matchAll(/\b([a-z][\w-]*-)\$\{/g)].map((match) => match[1]);
    const unknown = list('design-system/components').filter((file) => file.endsWith('.html')).flatMap((file) => {
      const html = read(file);
      const own = new Set(html.match(/(?<=<style>[\s\S]*\.)[a-zA-Z][\w-]*(?=[\s\S]*<\/style>)/g));
      return [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/))
        .filter((name) => name && !own.has(name) && !known.has(name) && !composed.some((prefix) => name.startsWith(prefix)))
        .map((name) => `${file}: ${name}`);
    });
    expect([...new Set(unknown)]).toEqual([]);
  });
});
