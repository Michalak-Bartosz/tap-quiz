import { describe, expect, it } from 'vitest';
import tokens from './tokens.css?raw';

// WCAG 2 contrast of the colour pairs the stylesheets actually paint, in all four themes.
// Text needs 4.5:1; large text, icons and focus rings need 3:1.

const css = tokens.replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const light = block(':root');
const dark = block(":root[data-theme='dark']");
const projector = block(":root[data-projector='on']");
const projectorDark = block(":root[data-projector='on'][data-theme='dark']");
const themes = {
  light,
  dark: { ...light, ...dark },
  projector: { ...light, ...projector },
  'projector-dark': { ...light, ...dark, ...projector, ...projectorDark },
};
type Theme = keyof typeof themes;

function rgb(theme: Theme, name: string): number[] {
  const value = themes[theme][name];
  const alias = value?.match(/^var\(--([\w-]+)\)$/);
  if (alias) return rgb(theme, alias[1]);
  const hex = value?.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (!hex) throw new Error(`--${name} is not a solid colour in ${theme}: ${value}`);
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
const luminance = (channels: number[]) => channels
  .map((v) => v / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
function ratio(theme: Theme, fg: string, bg: string): number {
  const [hi, lo] = [luminance(rgb(theme, fg)), luminance(rgb(theme, bg))].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

type Pair = [fg: string, bg: string, min: number];
const text = (fg: string, ...grounds: string[]): Pair[] => grounds.map((bg) => [fg, bg, 4.5]);
const mark = (fg: string, ...grounds: string[]): Pair[] => grounds.map((bg) => [fg, bg, 3]);

const shared: Pair[] = [
  ...text('ink', 'surface', 'card', 'low', 'container', 'high', 'primary-soft'),
  ...text('muted', 'surface', 'card', 'low'),
  ...text('primary', 'surface', 'card', 'low', 'primary-soft'),
  ...text('secondary', 'surface', 'card', 'secondary-soft'),
  ...text('danger', 'surface', 'card', 'secondary-soft'),
  ...text('success', 'surface', 'card', 'success-soft'),
  ...text('on-option', 'option-a', 'option-b', 'option-c', 'option-d'),
  ...text('amber-800', 'amber-100'),
  ...text('white', 'order-badge'), // 19px semibold digits on the Host's order list
  ...text('white', 'avatar-default', 'avatar-1', 'avatar-2', 'avatar-3', 'avatar-4'),
  ...mark('white', 'medal-gold', 'medal-silver', 'medal-bronze', 'result-wrong', 'podium-silver', 'podium-bronze', 'jade-900'),
  ...mark('primary', 'surface', 'card'), // focus ring
  ...text('surface', 'ink'), // skip link
  ...text('ink-light', 'white'), // answer badge
];
// Pairs whose foreground the stylesheets swap per theme.
const onLight: Pair[] = [...text('white', 'jade-900', 'jade-700', 'danger', 'primary'), ...mark('white', 'success')];
const onDark: Pair[] = [...text('jade-950', 'mint-300', 'primary'), ...text('ink-light', 'danger'), ...mark('jade-950', 'success')];

describe('colour contrast', () => {
  for (const theme of Object.keys(themes) as Theme[]) {
    it(`keeps every painted pair readable in the ${theme} theme`, () => {
      const failures = [...shared, ...(theme.endsWith('dark') ? onDark : onLight)]
        .filter(([fg, bg, min]) => ratio(theme, fg, bg) < min)
        .map(([fg, bg, min]) => `--${fg} on --${bg}: ${ratio(theme, fg, bg).toFixed(2)} (needs ${min})`);
      expect(failures).toEqual([]);
    });
  }
});
