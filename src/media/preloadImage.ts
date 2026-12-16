const requested = new Set<string>();

/** Starts fetching the next question's picture while the current one is on screen, so it appears at once. Data URLs are already in memory. */
export function preloadImage(url: string | undefined): void {
  if (!url || !/^https?:\/\//i.test(url) || requested.has(url) || typeof Image === 'undefined') return;
  requested.add(url);
  const image = new Image();
  image.decoding = 'async';
  image.onerror = () => requested.delete(url);
  image.src = url;
}
