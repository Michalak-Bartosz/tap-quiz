/** A points multiplier as text in the interface language: ×0.5 in English, ×0,5 in Polish. */
export const formatWeight = (weight: number, locale: string): string =>
  `×${new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(weight)}`;
