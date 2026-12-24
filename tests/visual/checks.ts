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
  return violations.map((violation) => {
    // For contrast the measured colours say more than the rule's title.
    const measured = violation.id === 'color-contrast' ? ` (${violation.nodes[0]?.any[0]?.message ?? ''})` : '';
    return `${violation.id}: ${violation.help} -> ${violation.nodes.slice(0, 3).map((node) => node.target.join(' ')).join(' | ')}${measured}`;
  });
}

/**
 * Layout rules: nothing scrolls or sticks out sideways, no text is cut off inside its box or covered by a time bar, short
 * labels stay on one line, a one-line toast is no taller than its line, the top bar stays apart, touch controls are at
 * least 44px, a Host display fits a TV and what has to be reached is on screen.
 */
export async function layoutProblems(page: Page, size: Size, touch: boolean, state: State, longText = false): Promise<string[]> {
  const landscape = touch && size.width > size.height && size.height <= 420;
  const phone = touch && Math.min(size.width, size.height) <= 430 && size.width < size.height;
  const rules = {
    touch,
    tv: Boolean(state.tv) && !touch && [720, 768, 1080, 2160].includes(size.height),
    reach: state.reach && (state.reach.on === 'landscape' ? landscape : phone) ? state.reach : null,
    safeArea: Boolean(state.safeArea) && !touch && size.width >= 1700,
    oneLine: longText ? null : state.oneLine ?? null,
  };
  return page.evaluate(({ touch: coarse, tv, reach, safeArea, oneLine }) => {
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
      if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden]')) continue;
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
      if (ownText && el.clientWidth > 1 && style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis') out.push(`text clipped: ${describe(el)} (${el.scrollWidth} > ${el.clientWidth})`);
      // Checkboxes, radios, sliders and file inputs are operated through their label or track. A small button may widen its
      // hit area with a pseudo element reaching past its edges.
      const tappable = el.matches('button, a[href], [role="button"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"])');
      const reachOut = getComputedStyle(el, '::after');
      const grow = reachOut.content !== 'none' && reachOut.position === 'absolute' ? Math.max(0, -parseFloat(reachOut.top) || 0) * 2 : 0;
      if (coarse && tappable && (rect.width + grow < 43.5 || rect.height + grow < 43.5)) {
        out.push(`touch target ${Math.round(rect.width)}x${Math.round(rect.height)}: ${describe(el)}`);
      }
    }
    // The boxes of an element's own words, one per line fragment.
    const textBoxes = (el: Element) => Array.from(el.childNodes).flatMap((node) => {
      if (node.nodeType !== Node.TEXT_NODE || !(node.textContent ?? '').trim()) return [];
      const range = document.createRange();
      range.selectNodeContents(node);
      return Array.from(range.getClientRects()).filter((box) => box.width > 0);
    });
    for (const el of oneLine ? Array.from(document.querySelectorAll(oneLine)) : []) {
      const boxes = textBoxes(el);
      if (boxes.some((box) => box.top >= boxes[0]!.bottom - 1)) out.push(`breaks onto a second line: ${describe(el)}`);
    }
    for (const bar of Array.from(document.querySelectorAll('.deadline-bar'))) {
      const line = bar.getBoundingClientRect();
      if (!line.height) continue;
      for (const el of Array.from(bar.parentElement!.querySelectorAll('*'))) {
        if (textBoxes(el).some((box) => box.bottom > line.top + 0.5 && box.top < line.bottom && box.right > line.left && box.left < line.right)) {
          out.push(`time bar covers: ${describe(el)}`);
        }
      }
    }
    for (const toast of Array.from(document.querySelectorAll('.toast-item'))) {
      const message = toast.querySelector('.toast-message');
      if (!message || toast.querySelector('.toast-body small, .toast-action')) continue;
      const line = parseFloat(getComputedStyle(message).lineHeight);
      const style = getComputedStyle(toast);
      const air = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((sum, key) => sum + parseFloat(style[key as 'paddingTop']), 0);
      const height = (toast as HTMLElement).offsetHeight;
      if (message.getBoundingClientRect().height < line * 1.5 && height > line + air + 6) out.push(`one-line toast is ${height}px high for a ${Math.round(line)}px line`);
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
