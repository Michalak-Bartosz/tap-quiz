/** What every state must keep to at every size. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { State } from './registry';
import type { Size } from './stage';

/** Rule violations of axe (WCAG 2 A/AA and best practice), one line each. */
export async function accessibilityProblems(page: Page, popup = false): Promise<string[]> {
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']);
  // An open menu or listbox is portalled to <body>, outside every landmark by design.
  if (popup) axe.exclude('[role="menu"]').exclude('.select-menu');
  const { violations } = await axe.analyze();
  return violations.map((violation) => `${violation.id}: ${violation.help} -> ${violation.nodes.slice(0, 3).map((node) => node.target.join(' ')).join(' | ')}`);
}

/**
 * Layout rules: nothing scrolls or sticks out sideways, no text is cut off inside its box, the top bar stays apart, touch
 * controls are at least 44px, a Host display fits a TV and what has to be reached is on screen.
 */
export async function layoutProblems(page: Page, size: Size, touch: boolean, state: State): Promise<string[]> {
  const landscape = touch && size.width > size.height && size.height <= 420;
  const phone = touch && Math.min(size.width, size.height) <= 430 && size.width < size.height;
  const rules = {
    touch,
    tv: Boolean(state.tv) && !touch && [720, 1080, 2160].includes(size.height),
    reach: state.reach && (state.reach.on === 'landscape' ? landscape : phone) ? state.reach : null,
    safeArea: Boolean(state.safeArea) && !touch && size.width >= 1700,
  };
  return page.evaluate(({ touch: coarse, tv, reach, safeArea }) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    if (tv && document.documentElement.scrollHeight > innerHeight + 2) out.push(`does not fit the TV: ${document.documentElement.scrollHeight} > ${innerHeight}`);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    const brand = document.querySelector('.topbar .brand')?.getBoundingClientRect();
    const actions = document.querySelector('.topbar-actions')?.getBoundingClientRect();
    if (brand && actions && brand.right > actions.left + 1) out.push('top bar: the brand overlaps the controls');
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      // A zoomed picture is deliberately larger than its clipped stage.
      if (el.matches('.image-stage > img, .image-start-frame img')) continue;
      let scroller = el.parentElement; let inScroller = false;
      while (scroller && scroller !== document.body) {
        const overflow = getComputedStyle(scroller).overflowX;
        if (/(auto|scroll)/.test(overflow) && scroller.scrollWidth > scroller.clientWidth) { inScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (inScroller) continue;
      if (rect.right > vw + 1 || rect.left < -1) out.push(`outside viewport: ${describe(el)} [${Math.round(rect.left)}..${Math.round(rect.right)} of ${vw}]`);
      const ownText = Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim());
      if (ownText && style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis') out.push(`text clipped: ${describe(el)} (${el.scrollWidth} > ${el.clientWidth})`);
      // The content of a closed <details> is not shown, so it cannot be tapped. Checkboxes, radios, sliders and file
      // inputs are operated through their label or track.
      const tappable = el.matches('button, a[href], [role="button"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"])');
      if (coarse && tappable && !(el.closest('details:not([open])') && !el.closest('summary')) && (rect.width < 43.5 || rect.height < 43.5)) {
        out.push(`touch target ${Math.round(rect.width)}x${Math.round(rect.height)}: ${describe(el)}`);
      }
    }
    if (reach) {
      for (const el of Array.from(document.querySelectorAll(reach.selector))) {
        const rect = el.getBoundingClientRect();
        if (rect.top < -0.5 || rect.bottom > innerHeight + 0.5) out.push(`needs scrolling to reach: ${describe(el)} [${Math.round(rect.top)}..${Math.round(rect.bottom)} of ${innerHeight}]`);
        if (reach.minHeight && rect.height < reach.minHeight) out.push(`too small: ${describe(el)} is ${Math.round(rect.height)}px high`);
      }
    }
    if (safeArea) {
      const boxes = Array.from(document.querySelectorAll('main > *, main')).map((el) => el.getBoundingClientRect()).filter((rect) => rect.width > 0);
      const margin = Math.min(...boxes.map((rect) => Math.min(rect.left, vw - rect.right)));
      if (margin < vw * 0.04) out.push(`content reaches into the TV's edge strip (${Math.round(margin)}px of ${vw})`);
    }
    return Array.from(new Set(out)).slice(0, 12);
  }, rules);
}
