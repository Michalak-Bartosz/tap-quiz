import type { Locale } from './index';

/** A number of a quiz (a slider value) as it is shown and typed: Polish uses a decimal comma. Never grouped: years stay years. */
export function formatNumberText(value: number | undefined, locale: string): string {
  if (value === undefined) return '';
  return locale.startsWith('pl') ? String(value).replace('.', ',') : String(value);
}

/** Seconds with one decimal in the locale's own notation (Polish "1,2", English "1.2"). */
export function formatSeconds(milliseconds: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(milliseconds / 1000);
}

export type CopyValues = Record<string, string | number>;

/** Replaces every `{name}` placeholder of a copy string with its value. */
export function interpolate(text: string, values?: CopyValues): string {
  return Object.entries(values ?? {}).reduce((result, [name, value]) => result.split(`{${name}}`).join(String(value)), text);
}

/** Round points with an explicit sign: "+500", "−500" (real minus), and a bare "0" when nothing was scored. */
export function formatRoundPoints(points: number, locale: Locale): string {
  const formatted = new Intl.NumberFormat(locale).format(Math.abs(points));
  if (points > 0) return `+${formatted}`;
  if (points < 0) return `\u2212${formatted}`;
  return formatted;
}
