import { useLayoutEffect, useRef } from 'react';

/** How many lines past the stylesheet's limit a label may take; an option as long as the editor allows still ends in "…". */
const EXTRA_LINES = 3;

const pageScrolls = () => document.documentElement.scrollHeight - document.documentElement.clientHeight > 1;
// A cut label hides a whole line; a few pixels are only the font's descenders.
const isCut = (label: HTMLElement) => label.scrollHeight - label.clientHeight > 3;

/** Gives the cut labels one more line at a time, for as long as the page still fits without scrolling. */
function addLines(labels: HTMLElement[]): void {
  for (const label of labels) label.style.removeProperty('-webkit-line-clamp');
  for (let extra = 0; extra < EXTRA_LINES; extra += 1) {
    const cut = labels.filter(isCut);
    if (!cut.length || pageScrolls()) return;
    const before = cut.map((label) => label.style.getPropertyValue('-webkit-line-clamp'));
    const limits = cut.map((label) => Number(getComputedStyle(label).getPropertyValue('-webkit-line-clamp')));
    cut.forEach((label, index) => label.style.setProperty('-webkit-line-clamp', String(limits[index] + 1)));
    if (pageScrolls()) {
      cut.forEach((label, index) => label.style.setProperty('-webkit-line-clamp', before[index]));
      return;
    }
  }
}

/** More lines first; a screen too low for them sets the answers smaller (result-labels.css) and tries once more. */
function fitLabels(list: HTMLElement): void {
  const labels = [...list.querySelectorAll<HTMLElement>(':scope > div > span')];
  list.removeAttribute('data-tight');
  addLines(labels);
  const cut = labels.some(isCut);
  if (!cut && !pageScrolls()) return;
  list.setAttribute('data-tight', '');
  addLines(labels);
  // Nothing was cut and the screen scrolls either way: keep the larger type.
  if (cut || !pageScrolls()) return;
  list.removeAttribute('data-tight');
  addLines(labels);
}

/**
 * The bars of a round's result are read by the whole room, so no answer should end in "…" while the screen has height to
 * spare. CSS cannot tell how much is left below them (it depends on the question, the answers and the ranking), so the
 * stylesheet sets the lines every screen holds and this adds the ones that fit. Returns the ref of the list of bars.
 */
export function useWholeBarLabels() {
  const listRef = useRef<HTMLDivElement>(null);
  // After every render: a correction or another view of the ranking changes what fits.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let frame = 0;
    const refit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitLabels(list));
    };
    fitLabels(list);
    window.addEventListener('resize', refit);
    // The projector view and late fonts change the type of the bars, and so their height, without a render or a resize.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refit);
    observer?.observe(list);
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', refit);
      observer?.disconnect();
    };
  });
  return listRef;
}
