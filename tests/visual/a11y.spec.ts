import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ROOM_FLOW_TIMEOUT_MS, seed, settle, VIEWPORTS, walkRoomScreens, walkStaticScreens, type Locale, type Theme } from './support';

/**
 * Accessibility baseline: rule ids that are known and accepted per screen (see tests/visual/README.md).
 * A screen fails on any violation that is not listed, so the app can only get better.
 * Run with A11Y_REPORT=1 to print the full list of current violations.
 */
const baseline: Record<string, string[]> = JSON.parse(readFileSync(new URL('./a11y-baseline.json', import.meta.url), 'utf8'));
delete baseline._comment as never;

const COMBOS: Array<{ theme: Theme; locale: Locale; viewport: keyof typeof VIEWPORTS }> = [
  { theme: 'light', locale: 'en', viewport: 'desktop' },
  { theme: 'dark', locale: 'pl', viewport: 'phone' },
];

for (const combo of COMBOS) {
  const id = `${combo.viewport}-${combo.theme}-${combo.locale}`;

  const check = async (page: import('@playwright/test').Page, name: string) => {
    await settle(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
    const found = violations.map((v) => v.id);
    if (process.env.A11Y_REPORT) {
      for (const v of violations) console.log(`A11Y ${name} [${id}] ${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }
    const allowed = new Set([...(baseline['*'] ?? []), ...(baseline[name] ?? [])]);
    const fresh = violations.filter((v) => !allowed.has(v.id));
    expect.soft(fresh.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), `${name} [${id}] new accessibility violations`).toEqual([]);
    return found;
  };

  test.describe(`a11y ${id}`, () => {
    test('library, creator, join, practice', async ({ context, page }) => {
      await seed(context, combo);
      await page.setViewportSize(VIEWPORTS[combo.viewport]);
      await walkStaticScreens(page, check);
    });

    test('host and player room flow', async ({ context, page }) => {
      test.setTimeout(ROOM_FLOW_TIMEOUT_MS);
      await seed(context, combo);
      await page.close();
      await walkRoomScreens(context, VIEWPORTS[combo.viewport], check);
    });
  });
}
