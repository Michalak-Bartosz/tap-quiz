import { describe, expect, it } from 'vitest';

// Colours live in src/styles/tokens.css; quiz-art.css holds the quiz artwork palette (data, not UI chrome).
const ALLOWED = ['/tokens.css', '/quiz-art.css'];
const sheets = import.meta.glob<string>('/src/**/*.css', { query: '?raw', import: 'default', eager: true });

describe('design tokens', () => {
  it('keeps literal colours and on-scale font sizes out of component styles', () => {
    const offenders: string[] = [];
    for (const [file, css] of Object.entries(sheets)) {
      if (ALLOWED.some((name) => file.endsWith(name))) continue;
      css.split('\n').forEach((line: string, i: number) => {
        if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(line)) offenders.push(`${file}:${i + 1} literal colour`);
        if (/box-shadow:[^;]*\d+px/.test(line) && !line.includes('var(--elev') && !/box-shadow:\s*(inset|0 0 )/.test(line)) offenders.push(`${file}:${i + 1} use an --elev-* token`);
        if (/font-size:\s*(11|12|13|14|16|18|20|24)px/.test(line)) offenders.push(`${file}:${i + 1} use a --fs-* token`);
        // Lengths are rem (they follow the browser font size); --hairline in tokens.css is the only px value.
        if (!file.endsWith('/tokens.css') && /(^|[^\w.#-])-?\d*\.?\d+px\b/.test(line.replace(/\/\*.*?\*\//g, '').replace(/^\s*\*.*$/, ''))) offenders.push(`${file}:${i + 1} use rem or a token, not px`);
      });
    }
    expect(Object.keys(sheets).length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});
