import { useMemo } from 'react';
import { interpolate, type CopyValues } from '../i18n/format';
import type { Locale } from '../i18n';
import { translationPanelCopy } from '../i18n/copy/translationPanel';

type TranslationTextKey = keyof typeof translationPanelCopy.en;

/** Exported for tests that check the copy against the labels of the real UI. */
export const translationDictionaries: Record<Locale, Record<TranslationTextKey, string>> = translationPanelCopy;

export type TranslationText = (key: TranslationTextKey, values?: CopyValues) => string;

export function useTranslationText(locale: Locale): TranslationText {
  return useMemo(() => {
    const dictionary = translationDictionaries[locale];
    return (key, values) => interpolate(dictionary[key], values);
  }, [locale]);
}

export function languageName(language: string, locale: Locale): string {
  try {
    const name = new Intl.DisplayNames(locale, { type: 'language' }).of(language) ?? language;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return language;
  }
}
