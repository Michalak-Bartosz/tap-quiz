import { describe, expect, it } from 'vitest';

// Colours, type sizes, corner radii and durations live in src/styles/tokens.css.
const ALLOWED = ['/tokens.css'];
const sheets = import.meta.glob<string>('/src/**/*.css', { query: '?raw', import: 'default', eager: true });

describe('design tokens', () => {
  it('keeps literal colours, type sizes, radii and durations out of component styles', () => {
    const offenders: string[] = [];
    for (const [file, css] of Object.entries(sheets)) {
      if (ALLOWED.some((name) => file.endsWith(name))) continue;
      // Comments are blanked (line numbers kept) and CRLF checkouts split the same way as LF ones.
      const code = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\r\n]/g, ''));
      code.split(/\r?\n/).forEach((line: string, i: number) => {
        if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(line)) offenders.push(`${file}:${i + 1} literal colour`);
        if (/box-shadow:[^;]*\d+px/.test(line) && !line.includes('var(--elev') && !/box-shadow:\s*(inset|0 0 )/.test(line)) offenders.push(`${file}:${i + 1} use an --elev-* token`);
        if (/font-size:\s*(11|12|13|14|16|18|20|24)px/.test(line)) offenders.push(`${file}:${i + 1} use a --fs-* token`);
        if (/(?:^|[;{\s])font-size:\s*[\d.]+rem|(?:^|[;{\s])font:[^;]*\s[\d.]+rem/.test(line.replace(/clamp\([^)]*\)/g, ''))) offenders.push(`${file}:${i + 1} use a --fs-* token`);
        if (/border-radius:\s*[\d.]+rem/.test(line)) offenders.push(`${file}:${i + 1} use a --radius-* token`);
        // Kill switches for reduced motion (!important, 0.01ms) are the only literal times allowed.
        if (/(?:transition|animation)[\w-]*:/.test(line) && !line.includes('!important') && /(?<![\w.-])\d*\.?\d+m?s(?![\w-])/.test(line.replace(/var\([^)]*\)/g, '').replace(/(?<![\w.-])0m?s(?![\w-])/g, ''))) offenders.push(`${file}:${i + 1} use a --dur-* token`);
        // Lengths are rem (they follow the browser font size); --hairline in tokens.css is the only px value.
        if (!file.endsWith('/tokens.css') && /(^|[^\w.#-])-?\d*\.?\d+px\b/.test(line)) offenders.push(`${file}:${i + 1} use rem or a token, not px`);
      });
    }
    expect(Object.keys(sheets).length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});
