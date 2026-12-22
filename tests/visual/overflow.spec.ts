import { expect, test, type Page } from '@playwright/test';
import { LONG_TEXT_QUIZ, ROOM_FLOW_TIMEOUT_MS, seed, settle, VIEWPORTS, walkRoomScreens, walkStaticScreens, type Locale } from './support';

/**
 * Layout robustness for the longer language (Polish) and the narrowest screens:
 * no horizontal page scroll, nothing wider than the viewport, no text clipped inside its own box.
 */
async function overflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) problems.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      // Skip anything inside a deliberately scrolling container.
      let scroller = el.parentElement; let inScroller = false;
      while (scroller && scroller !== document.body) {
        const o = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(o.overflowX) && scroller.scrollWidth > scroller.clientWidth) { inScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (inScroller) continue;
      if (rect.right > vw + 1 || rect.left < -1) problems.push(`outside viewport: ${describe(el)} [${Math.round(rect.left)}..${Math.round(rect.right)} of ${vw}]`);
      const ownText = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
      if (ownText && style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis') {
        problems.push(`text clipped: ${describe(el)} (${el.scrollWidth} > ${el.clientWidth})`);
      }
    }
    return Array.from(new Set(problems)).slice(0, 15);
  });
}

/** Known defects awaiting an app fix (remove the entry when fixed). */
const KNOWN: RegExp[] = [];

for (const locale of ['pl', 'en'] as Locale[]) {
  for (const viewport of ['phone', 'tablet', 'desktop'] as const) {
    test.describe(`overflow ${locale} ${viewport}`, () => {
      const check = async (page: Page, name: string) => {
        await settle(page);
        expect.soft((await overflowProblems(page)).filter((p) => !KNOWN.some((k) => k.test(p))), `${name} [${locale} ${viewport}]`).toEqual([]);
      };

      test('static screens', async ({ context, page }) => {
        await seed(context, { locale, theme: 'light' });
        await page.setViewportSize(VIEWPORTS[viewport]);
        await walkStaticScreens(page, check);
      });

      test('room flow', async ({ context, page }) => {
        test.setTimeout(ROOM_FLOW_TIMEOUT_MS);
        await seed(context, { locale, theme: 'light' });
        await page.close();
        await walkRoomScreens(context, VIEWPORTS[viewport], check);
      });

      test('room flow with very long unbroken texts', async ({ context, page }) => {
        test.setTimeout(ROOM_FLOW_TIMEOUT_MS);
        await seed(context, { locale, theme: 'light' }, LONG_TEXT_QUIZ);
        await page.close();
        await walkRoomScreens(context, VIEWPORTS[viewport], check, LONG_TEXT_QUIZ);
      });
    });
  }
}
