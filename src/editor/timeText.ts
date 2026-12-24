/** A moment of a clip as written in a field: seconds below a minute ("7.5"), then "1:30" or "1:02:03". */
import { formatNumberText } from '../i18n/format';
import { parseNumberText } from './numberText';

export function formatTimeText(value: number | undefined, locale: string): string {
  if (value === undefined || value < 60) return formatNumberText(value, locale);
  const rounded = Math.round(value * 1000) / 1000;
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor(rounded / 60) % 60;
  const seconds = Math.round((rounded % 60) * 1000) / 1000;
  const tail = `${seconds < 10 ? '0' : ''}${formatNumberText(seconds, locale)}`;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`;
}

/** Reads "90", "1:30" or "1:02:03" back to seconds; anything unfinished is undefined. */
export function parseTimeText(text: string, locale: string): number | undefined {
  const parts = text.trim().split(':');
  if (parts.length > 3) return undefined;
  let total = 0;
  for (const [index, part] of parts.entries()) {
    const value = parseNumberText(part, locale);
    if (value === undefined || value < 0 || (index > 0 && value >= 60) || (index < parts.length - 1 && !Number.isInteger(value))) return undefined;
    total = total * 60 + value;
  }
  return total;
}
