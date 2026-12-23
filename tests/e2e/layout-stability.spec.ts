import { expect, test, type Page } from '@playwright/test';
import { animationsDone } from './helpers/settle';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'phone', width: 390, height: 844 },
];

type Rect = { x: number; y: number; w: number; h: number };

/** Geometry of every visible element, keyed by its position in the DOM tree. */
async function snapshot(page: Page, scope: string): Promise<Record<string, Rect>> {
  return page.evaluate((sel) => {
    const out: Record<string, Rect> = {};
    const root = document.querySelector(sel);
    if (!root) return out;
    const walk = (el: Element, path: string) => {
      const r = el.getBoundingClientRect();
      if (el.namespaceURI === 'http://www.w3.org/2000/svg' && el.tagName !== 'svg') return; // glyph bounds differ per icon
      if (r.width || r.height) out[`${path}<${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]}>`] = { x: r.x, y: r.y, w: r.width, h: r.height };
      Array.from(el.children).forEach((child, i) => walk(child, `${path}/${i}`));
    };
    walk(root, '');
    return out;
  }, scope);
}

function diff(before: Record<string, Rect>, after: Record<string, Rect>, tolerance = 0.6) {
  const moved: string[] = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key];
    const b = after[key];
    if (!a || !b) { moved.push(`${key} ${a ? 'removed' : 'added'}`); continue; }
    if (['x', 'y', 'w', 'h'].some((k) => Math.abs(a[k as keyof Rect] - b[k as keyof Rect]) > tolerance)) {
      moved.push(`${key} ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
    }
  }
  return moved;
}

async function settle(page: Page) {
  await page.mouse.move(0, 0); // a pointer resting on a button lifts it (hover), which is not a layout shift
  // A lazy screen shows a skeleton first, and its parts keep arriving for a while on a busy runner: a snapshot taken then is stale.
  await expect(page.locator('.screen-skeleton')).toHaveCount(0);
  let last = '';
  await expect.poll(async () => {
    await animationsDone(page); // also the colour and background transitions
    const previous = last;
    last = JSON.stringify(await snapshot(page, '.app-shell'));
    return last === previous;
  }, { intervals: [250] }).toBe(true);
}

async function setLocale(page: Page, locale: 'en' | 'pl') {
  await page.locator('.language-toggle').getByRole('button', { name: locale === 'en' ? 'English' : 'Polski' }).click();
  await settle(page);
}

async function toggleTheme(page: Page) {
  await page.locator('.theme-toggle:not(.haptics-toggle)').click();
  await settle(page);
}

// Every opener ends on the screen's own content: a lazy screen shows a skeleton first, and a snapshot of that is stale
// as soon as the real screen arrives.
const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  library: async (page) => { await page.locator('.quiz-card').first().waitFor(); },
  creator: async (page) => { await page.locator('.quiz-grid, .welcome-row').first().waitFor(); await page.getByRole('button', { name: /Create quiz|Utwórz quiz/ }).first().click(); await page.locator('.editor-page').waitFor(); },
  join: async (page) => { await page.goto('/?join=ABCD1234#key=abc'); await page.locator('.join-page').waitFor(); },
  practice: async (page) => { await page.locator('.quiz-card').first().getByRole('button', { name: /Practice|Ćwicz|Trening/ }).first().click(); await page.getByRole('button', { name: /Start practice|Zacznij|Rozpocznij/ }).waitFor(); },
};

for (const viewport of VIEWPORTS) {
  for (const [screenName, open] of Object.entries(SCREENS)) {
    test.describe(`${screenName} @ ${viewport.name}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.addInitScript(() => {
          if (!localStorage.getItem('tapquiz_settings_v1')) {
            localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
          }
        });
        await page.goto('/');
        await open(page);
        await settle(page);
      });

      test('switching the theme moves nothing', async ({ page }) => {
        const before = await snapshot(page, '.app-shell');
        await toggleTheme(page);
        expect(diff(before, await snapshot(page, '.app-shell'))).toEqual([]);
        await toggleTheme(page);
        expect(diff(before, await snapshot(page, '.app-shell'))).toEqual([]);
      });

      test('switching the language keeps the top bar and its controls in place', async ({ page }) => {
        const before = await snapshot(page, '.topbar-actions');
        const brandBefore = await snapshot(page, '.topbar .brand-mark');
        await setLocale(page, 'pl');
        expect(diff(before, await snapshot(page, '.topbar-actions'))).toEqual([]);
        expect(diff(brandBefore, await snapshot(page, '.topbar .brand-mark'))).toEqual([]);
        const topbarHeight = await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().height);
        await setLocale(page, 'en');
        expect(await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().height)).toBe(topbarHeight);
      });
    });
  }
}

for (const locale of ['en', 'pl']) {
  test(`the brand is not truncated at 320px (${locale})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: l, theme: 'light', hapticsEnabled: false })), locale);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    const brand = page.locator('.brand strong');
    await expect(brand).toBeVisible();
    const fits = await brand.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= window.innerWidth);
    expect(fits).toBe(true);
    const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noHScroll).toBe(true);
    const actionsRight = await page.locator('.topbar-actions').evaluate((el) => el.getBoundingClientRect().right);
    expect(actionsRight).toBeLessThanOrEqual(320);
  });
}
