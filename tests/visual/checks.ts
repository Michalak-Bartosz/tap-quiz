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
 * least 44px, the parts of a dialog keep apart, a Host display fits a TV and what has to be reached is on screen.
 */
export async function layoutProblems(page: Page, size: Size, touch: boolean, state: State, longText = false, largeText = false): Promise<string[]> {
  const landscape = touch && size.width > size.height && size.height <= 420;
  const phone = touch && Math.min(size.width, size.height) <= 430 && size.width < size.height;
  const rules = {
    touch,
    tv: Boolean(state.tv) && !touch && [720, 768, 1080, 2160].includes(size.height),
    reach: state.reach && (state.reach.on === 'landscape' ? landscape : phone) ? state.reach : null,
    safeArea: Boolean(state.safeArea) && !touch && size.width >= 1700,
    oneLine: longText ? null : state.oneLine ?? null,
    // Very long words may break anywhere or be cut with an ellipsis; real ones may not.
    largeText: largeText && !longText,
  };
  return page.evaluate(({ touch: coarse, tv, reach, safeArea, oneLine, largeText }) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    if (tv && document.documentElement.scrollHeight > innerHeight + 2) out.push(`does not fit the TV: ${document.documentElement.scrollHeight} > ${innerHeight}`);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    const brand = document.querySelector('.topbar .brand')?.getBoundingClientRect();
    const actions = document.querySelector('.topbar-actions')?.getBoundingClientRect();
    // With a large default font the controls take a row of their own, under the brand.
    if (brand && actions && brand.right > actions.left + 1 && brand.bottom > actions.top + 1 && brand.top < actions.bottom - 1) out.push('top bar: the brand overlaps the controls');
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
      // Words or an icon drawn past the button's own box overlap the neighbour.
      if (el.matches('button') && !grow && style.overflowX === 'visible' && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1) out.push(`spills out of its button: ${describe(el)} (${el.scrollWidth} > ${el.clientWidth})`);
      // A text field has to show a few words of what is typed into it.
      if (el.matches('textarea, input:not([type]):not([inputmode]), input[type="text"]:not([inputmode])') && rect.width < 5 * parseFloat(getComputedStyle(document.documentElement).fontSize)) out.push(`field too narrow: ${describe(el)} is ${Math.round(rect.width)}px`);
      if (coarse && tappable && (rect.width + grow < 43.5 || rect.height + grow < 43.5)) {
        out.push(`touch target ${Math.round(rect.width)}x${Math.round(rect.height)}: ${describe(el)}`);
      }
    }
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // An answer tile grows with its words: they never reach past it.
    for (const tile of Array.from(document.querySelectorAll('main:not(.editor-studio) .answer-option'))) {
      if (tile.checkVisibility() && tile.scrollHeight > tile.clientHeight + 2) out.push(`does not fit its tile: ${describe(tile)} (${tile.scrollHeight} > ${tile.clientHeight})`);
    }
    // A scrolling list in a dialog keeps a readable height: the dialog scrolls instead of squeezing it.
    for (const part of Array.from(document.querySelectorAll('[aria-modal="true"] > *'))) {
      if (/(auto|scroll)/.test(getComputedStyle(part).overflowY) && part.scrollHeight > part.clientHeight + 2 && part.clientHeight < innerHeight * 0.3) out.push(`squeezed in its dialog: ${describe(part)} (${part.clientHeight} of ${part.scrollHeight})`);
    }
    // With large letters a box must not get so narrow that words break apart or a name is cut to a few letters.
    for (const el of largeText ? Array.from(document.body.querySelectorAll('*')) : []) {
      if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden], option')) continue;
      const style = getComputedStyle(el);
      // Previews clamped to a few lines are meant to be cut.
      if (style.getPropertyValue('-webkit-line-clamp') !== 'none') continue;
      if (!el.matches('input') && style.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && el.clientWidth < 9 * rem) out.push(`cut to a few letters: ${describe(el)} (${el.clientWidth}px)`);
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        for (const word of (node.textContent ?? '').matchAll(/[^\s\-/–—]+/g)) {
          if (word[0].length > 12 || /[.:_=?&]./.test(word[0])) continue;
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const lines = Array.from(range.getClientRects()).filter((box) => box.width > 0);
          if (lines.some((box) => box.top >= lines[0]!.bottom - 2)) out.push(`word broken apart: "${word[0]}" in ${describe(el)}`);
        }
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
    // A dialog with more than the window holds scrolls; it never draws one of its parts over the next.
    for (const dialog of Array.from(document.querySelectorAll('[aria-modal="true"]'))) {
      let above: Element | null = null;
      for (const part of Array.from(dialog.children)) {
        const style = getComputedStyle(part);
        if (!part.getBoundingClientRect().height || style.position === 'absolute' || style.position === 'fixed' || style.position === 'sticky') continue;
        const box = part.getBoundingClientRect();
        const before = above?.getBoundingClientRect();
        if (before && box.top < before.bottom - 1 && box.left < before.right - 1 && box.right > before.left + 1) out.push(`in a dialog ${describe(above!)} covers ${describe(part)}`);
        above = part;
      }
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

/**
 * Windows High Contrast paints over every background, so whatever is drawn by one alone (a bar, a dot, the track of a
 * slider) disappears unless forced-colors.css gives it a system colour. Every such mark on screen must still be seen.
 */
export async function highContrastProblems(page: Page): Promise<string[]> {
  const gone = await vanishedMarks(page);
  if (!gone.length) return [];
  // A clip that starts or stops moves its marks between the measuring and the picture: only what stays gone counts.
  await page.waitForTimeout(500);
  const still = new Set(await vanishedMarks(page));
  return gone.filter((line) => still.has(line));
}

async function vanishedMarks(page: Page): Promise<string[]> {
  // High contrast adds borders of its own, so the marks are measured where they are in it.
  await page.emulateMedia({ forcedColors: 'active' });
  const marks = await page.evaluate(async () => {
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    // A moving mark would not be where it was measured by the time the picture is taken. The switch of colours itself
    // starts transitions, which are only seen at their end.
    for (const animation of document.getAnimations()) animation instanceof CSSTransition ? animation.finish() : animation.pause();
    const out: Array<{ name: string; x: number; y: number; width: number; height: number }> = [];
    const painted = (style: CSSStyleDeclaration) => style.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(style.backgroundColor);
    const add = (el: Element, pseudo: string, box: { x: number; y: number; width: number; height: number }) => {
      if (box.width < 3 || box.height < 3 || box.x < 0 || box.y < 0 || box.x + box.width > innerWidth || box.y + box.height > innerHeight) return;
      // Something else lies over it (a dialog, a menu): it is not what is being looked at.
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (top && !el.contains(top) && !top.contains(el)) return;
      out.push({ name: `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}${pseudo} in .${el.parentElement?.getAttribute('class') ?? ''}`, ...box });
    };
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest('svg, .confetti, .sr-only, [hidden]')) continue;
      const { x, y, width, height } = el.getBoundingClientRect();
      // A slider's track is read to the right of where its knob usually rests.
      if (el.matches('input[type="range"]')) { add(el, '', { x: x + width * 0.75, y, width: width * 0.2, height }); continue; }
      if ((el.textContent ?? '').trim() || el.querySelector('img, svg, canvas, video, input') || el.matches('img, svg, canvas, video, input, textarea, br, hr')) continue;
      for (const pseudo of ['', '::before', '::after']) {
        const style = getComputedStyle(el, pseudo || null);
        if (pseudo && style.content === 'none') continue;
        if (painted(style)) add(el, pseudo, { x, y, width, height });
      }
    }
    return out;
  });
  const picture = (await page.screenshot({ animations: 'allow' })).toString('base64');
  await page.emulateMedia({ forcedColors: null });
  return page.evaluate(async ({ picture, marks }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${picture}`;
    await image.decode();
    const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    paint.drawImage(image, 0, 0);
    const scale = image.width / innerWidth;
    for (const animation of document.getAnimations()) animation.play();
    // Gone: the mark and the 3px around it are one colour.
    return marks.filter((box) => {
      const left = Math.max(0, Math.floor((box.x - 3) * scale));
      const top = Math.max(0, Math.floor((box.y - 3) * scale));
      const { data } = paint.getImageData(left, top, Math.ceil((box.width + 6) * scale), Math.ceil((box.height + 6) * scale));
      for (let at = 4; at < data.length; at += 4) {
        if (data[at + 3] && Math.abs(data[at]! - data[0]!) + Math.abs(data[at + 1]! - data[1]!) + Math.abs(data[at + 2]! - data[2]!) > 30) return false;
      }
      return true;
    }).map((box) => `gone in high contrast: ${box.name}`);
  }, { picture, marks });
}
