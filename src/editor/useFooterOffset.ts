import { useEffect, type RefObject } from 'react';

/** Publishes the height of a fixed bottom bar as `--studio-footer-h` so toasts can sit above it, and keeps the focused field clear of it. */
export function useFooterOffset(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const publish = () => {
      const fixed = getComputedStyle(element).position === 'fixed';
      root.style.setProperty('--studio-footer-h', fixed ? `${element.offsetHeight / parseFloat(getComputedStyle(root).fontSize)}rem` : '0rem');
    };
    // Safari ignores `scroll-padding` when Tab moves the focus, so a field can stay under the bar: scroll it clear.
    const uncover = (event: KeyboardEvent) => {
      const field = document.activeElement;
      if (event.key !== 'Tab' || !field || element.contains(field) || getComputedStyle(element).position !== 'fixed') return;
      const bottom = field.getBoundingClientRect().bottom;
      const top = element.getBoundingClientRect().top;
      if (bottom > top) window.scrollBy(0, bottom - top + field.getBoundingClientRect().height / 2);
    };
    window.addEventListener('keyup', uncover);
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(element);
    window.addEventListener('resize', publish);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', publish);
      window.removeEventListener('keyup', uncover);
      root.style.removeProperty('--studio-footer-h');
    };
  }, [ref]);
}
