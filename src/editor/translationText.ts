import { useMemo } from 'react';
import type { Locale } from '../i18n';

const en = {
  languageBarLabel: 'Quiz languages',
  baseBadge: 'base',
  addTranslation: 'Add translation',
  removeTranslation: 'Remove this translation',
  translationRemoved: 'Translation removed.',
  translationAdded: 'Translation added. Fill in the texts for each question.',
  baseLanguage: 'Quiz language',
  baseLanguageHint: 'The language the quiz is written in. Translations are optional.',
  progress: '{done} / {total} translated',
  complete: 'Complete',
  translating: 'Translating into {language}',
  original: 'Original ({language})',
  untranslatedHint: 'Blank fields fall back to the original text during the game.',
  titleField: 'Quiz title',
  descriptionField: 'Short description',
  questionField: 'Question',
  answerField: 'Answer {letter}',
  acceptedField: 'Accepted answers',
  acceptedAdd: 'Add accepted answer',
  acceptedRemove: 'Remove accepted answer',
  acceptedPlaceholder: 'Accepted answer',
  sliderNote: 'The slider values are the same in every language.',
  noTranslatable: 'Nothing to translate here.',
} as const;

const pl: Record<keyof typeof en, string> = {
  languageBarLabel: 'Języki quizu',
  baseBadge: 'bazowy',
  addTranslation: 'Dodaj tłumaczenie',
  removeTranslation: 'Usuń to tłumaczenie',
  translationRemoved: 'Usunięto tłumaczenie.',
  translationAdded: 'Dodano tłumaczenie. Uzupełnij teksty pytań.',
  baseLanguage: 'Język quizu',
  baseLanguageHint: 'Język, w którym napisano quiz. Tłumaczenia są opcjonalne.',
  progress: 'Przetłumaczono {done} / {total}',
  complete: 'Komplet',
  translating: 'Tłumaczysz na: {language}',
  original: 'Oryginał ({language})',
  untranslatedHint: 'Puste pola w grze zastąpi tekst oryginalny.',
  titleField: 'Tytuł quizu',
  descriptionField: 'Krótki opis',
  questionField: 'Pytanie',
  answerField: 'Odpowiedź {letter}',
  acceptedField: 'Akceptowane odpowiedzi',
  acceptedAdd: 'Dodaj akceptowaną odpowiedź',
  acceptedRemove: 'Usuń akceptowaną odpowiedź',
  acceptedPlaceholder: 'Akceptowana odpowiedź',
  sliderNote: 'Wartości suwaka są takie same w każdym języku.',
  noTranslatable: 'Nie ma tu nic do przetłumaczenia.',
};

/** Exported for tests that check the copy against the labels of the real UI. */
export const translationDictionaries: Record<Locale, Record<keyof typeof en, string>> = { en, pl };

type TranslationTextKey = keyof typeof en;
export type TranslationText = (key: TranslationTextKey, values?: Record<string, string | number>) => string;

export function useTranslationText(locale: Locale): TranslationText {
  return useMemo(() => {
    const dictionary = { en, pl }[locale];
    return (key, values) => Object.entries(values ?? {}).reduce(
      (text, [name, value]) => text.split(`{${name}}`).join(String(value)), dictionary[key] as string);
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
