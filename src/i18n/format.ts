import type { Locale } from './index';

/** Seconds with one decimal in the locale's own notation (Polish "1,2", English "1.2"). */
export function formatSeconds(milliseconds: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(milliseconds / 1000);
}

export type CopyValues = Record<string, string | number>;

/** Replaces every `{name}` placeholder of a copy string with its value. */
export function interpolate(text: string, values?: CopyValues): string {
  return Object.entries(values ?? {}).reduce((result, [name, value]) => result.split(`{${name}}`).join(String(value)), text);
}
