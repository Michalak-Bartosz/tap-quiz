/** How a number is written in a form field: Polish uses a decimal comma, like the "×1,5" chips next to it. */
export function formatNumberText(value: number | undefined, locale: string): string {
  if (value === undefined) return '';
  return locale.startsWith('pl') ? String(value).replace('.', ',') : String(value);
}

/**
 * Reads what the author typed. Both "1.5" and "1,5" mean one and a half in every language; only English groups
 * thousands with commas ("1,000"). Anything unfinished or not a number is undefined.
 */
export function parseNumberText(text: string, locale: string): number | undefined {
  const compact = text.replace(/\s/g, '');
  const plain = !locale.startsWith('pl') && /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(compact) ? compact.replace(/,/g, '') : compact.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(plain)) return undefined;
  const value = Number(plain);
  return Number.isFinite(value) ? value : undefined;
}

/** The value one arrow key press away, kept inside the limits and free of floating point noise (0.1 + 0.2). */
export function stepNumber(value: number | undefined, direction: 1 | -1, { step = 1, min = -Infinity, max = Infinity }: { step?: number; min?: number; max?: number }): number {
  const next = Number(((value ?? 0) + direction * step).toPrecision(12));
  return Math.min(max, Math.max(min, next));
}
