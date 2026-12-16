/** Lower-cases text and drops accents (also Polish ł), so "Żółw" matches a search for "zolw". */
export function foldText(text: string, locale?: string): string {
  return text
    .toLocaleLowerCase(locale)
    .replace(/ł/g, 'l')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
