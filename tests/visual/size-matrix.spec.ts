import { expect, test, type Page } from '@playwright/test';
import { seed, settle, walkRoomScreens, walkStaticScreens } from './support';

/**
 * The app is used on very different screens: TVs and projectors read from a distance (1366x768 up to 4K), tablets in both
 * orientations and phones from 320px wide, also held sideways. Every screen is walked at each size and must keep to a few
 * rules: no horizontal scroll, controls of at least 44px on touch devices, a Host that does not scroll on a TV, an intact top bar,
 * and answers reachable without scrolling on a phone held sideways.
 */
const SIZES = {
  'tv-768p': { width: 1366, height: 768, touch: false },
  'tv-1080p': { width: 1920, height: 1080, touch: false },
  'tv-4k': { width: 3840, height: 2160, touch: false },
  'tablet-portrait': { width: 768, height: 1024, touch: true },
  'tablet-landscape': { width: 1024, height: 768, touch: true },
  'phone-320': { width: 320, height: 568, touch: true },
  'phone-430': { width: 430, height: 932, touch: true },
  'phone-landscape': { width: 667, height: 375, touch: true },
} as const;

async function problems(page: Page, touch: boolean): Promise<string[]> {
  return page.evaluate((touch) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    const brand = document.querySelector('.topbar .brand')?.getBoundingClientRect();
    const actions = document.querySelector('.topbar-actions')?.getBoundingClientRect();
    if (brand && actions && brand.right > actions.left + 1) out.push('top bar: the brand overlaps the controls');
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      let scroller = el.parentElement; let inScroller = false;
      while (scroller && scroller !== document.body) {
        const o = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(o.overflowX) && scroller.scrollWidth > scroller.clientWidth) { inScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (inScroller) continue;
      if (rect.right > vw + 1 || rect.left < -1) out.push(`outside viewport: ${describe(el)} [${Math.round(rect.left)}..${Math.round(rect.right)} of ${vw}]`);
      // The content of a closed <details> is not shown, so it cannot be tapped.
      const hiddenInDetails = el.closest('details:not([open])') && !el.closest('summary');
      if (touch && !hiddenInDetails && el.matches('button, a[href], [role="button"], input:not([type="hidden"])')) {
        const input = el as HTMLInputElement;
        // Checkboxes, radios and sliders are operated through their label or track, which is checked as a whole.
        if (el.tagName === 'INPUT' && /checkbox|radio|range|file/.test(input.type)) continue;
        if (rect.width < 43.5 || rect.height < 43.5) out.push(`touch target ${Math.round(rect.width)}x${Math.round(rect.height)}: ${describe(el)}`);
      }
    }
    return Array.from(new Set(out)).slice(0, 12);
  }, touch);
}

for (const [name, size] of Object.entries(SIZES)) {
  test.describe(`size matrix ${name} ${size.width}x${size.height}`, () => {
    test.use({ hasTouch: size.touch, isMobile: size.touch });

    test('every screen fits and is usable', async ({ context, page }) => {
      test.setTimeout(150_000);
      await seed(context, { locale: 'pl', theme: 'light' });
      const check = async (p: Page, label: string) => {
        // Players always hold the phone in the same orientation as the Host device under test.
        if (label.startsWith('player')) await p.setViewportSize({ width: size.width, height: size.height });
        await settle(p);
        expect.soft(await problems(p, size.touch), `${label} @ ${name}`).toEqual([]);
        const tv = size.width >= 1700;
        if (tv && /^host-(lobby|question|results)$/.test(label)) {
          const [scrollHeight, innerHeight] = await p.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
          expect.soft(scrollHeight, `${label} must fit one TV screen without scrolling`).toBeLessThanOrEqual(innerHeight + 2);
        }
        if (name === 'phone-landscape' && label === 'player-answering') {
          const lowest = await p.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.answer-option')).map((e) => e.getBoundingClientRect().bottom)));
          expect.soft(lowest, 'all four answers are reachable without scrolling on a phone held sideways').toBeLessThanOrEqual(size.height);
        }
      };
      await page.setViewportSize({ width: size.width, height: size.height });
      await walkStaticScreens(page, check);
      await page.close();
      await walkRoomScreens(context, { width: size.width, height: size.height }, check);
    });
  });
}
