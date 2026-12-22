import { describe, expect, it } from 'vitest';

const sheets = import.meta.glob<string>(['/src/**/*.css'], { eager: true, query: '?raw', import: 'default' });
const scripts = import.meta.glob<string>(['/src/**/*.tsx', '/src/editor/*.ts'], { eager: true, query: '?raw', import: 'default' });
const entries = Object.entries(sheets).map(([path, css]) => ({ path: path.replace(/^\//, ''), css }));
const tokens = entries.find((entry) => entry.path.endsWith('tokens.css'))!.css;
// Stylesheets that define their own data palette (quiz artwork, bundled fonts) are allowed literal values.
const components = entries.filter((entry) => !/tokens\.css$|quiz-art\.css$|fonts\.css$/.test(entry.path));

describe('design tokens', () => {
  it('defines every token the stylesheets use', () => {
    // Besides the stylesheets, components set a few custom properties inline (confetti drift, crop ratio).
    const inline = Object.values(scripts).flatMap((source) => [...source.matchAll(/['"](--[\w-]+)['"\s]/g)].map((match) => match[1]));
    const defined = new Set([...inline, ...entries.flatMap((entry) => [...entry.css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))]);
    const missing = new Set<string>();
    for (const { path, css } of entries) {
      for (const match of css.matchAll(/var\((--[\w-]+)/g)) if (!defined.has(match[1])) missing.add(`${path}: ${match[1]}`);
    }
    expect([...missing]).toEqual([]);
  });

  it('keeps hex colours in tokens.css only', () => {
    const offenders = components.filter(({ css }) => /#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('sizes type in rem so the UI follows the system font size', () => {
    const offenders = entries.filter(({ path, css }) => !/fonts\.css$/.test(path) && /(?:font-size|--fs-[\w]+|--tile-font):[^;}]*\d\s?px/.test(css.replace(/max\(16px, 1em\)/g, ''))).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('uses the z-index scale', () => {
    const offenders = components.filter(({ css }) => /z-index:\s*-?\d/.test(css)).map(({ path }) => path);
    expect(offenders).toEqual([]);
  });

  it('light and dark themes define the same semantic colours', () => {
    const block = (start: string) => tokens.slice(tokens.indexOf(start)).split('\n}')[0];
    const names = (text: string) => new Set([...text.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
    const dark = names(block(":root[data-theme='dark'] {"));
    const semantic = ['--surface', '--card', '--ink', '--muted', '--line', '--primary', '--secondary', '--success', '--danger', '--shadow-base'];
    for (const name of semantic) expect(dark.has(name), name).toBe(true);
  });
});
