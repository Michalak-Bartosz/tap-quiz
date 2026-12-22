import { useEffect, type RefObject } from 'react';

/** Publishes the height of a fixed bottom bar as `--studio-footer-h` so toasts can sit above it instead of covering it. */
export function useFooterOffset(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const publish = () => {
      const fixed = getComputedStyle(element).position === 'fixed';
      root.style.setProperty('--studio-footer-h', fixed ? `${element.offsetHeight / parseFloat(getComputedStyle(root).fontSize)}rem` : '0rem');
    };
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(element);
    window.addEventListener('resize', publish);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', publish);
      root.style.removeProperty('--studio-footer-h');
    };
  }, [ref]);
}
