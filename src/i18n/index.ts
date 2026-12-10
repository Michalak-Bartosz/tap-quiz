import { en } from './en';
import { pl } from './pl';
import { peerErrors, protocolErrors } from './errors';

export type { ProtocolErrorCode } from './errors';
export type Locale = 'en' | 'pl';

const translations: Record<Locale, Record<keyof typeof en, string>> = { en, pl };

export type TranslationKey = keyof typeof translations.en;
export type LocalizedError =
  | { kind: 'copy'; key: TranslationKey; values?: Record<string, string | number> }
  | { kind: 'protocol'; code: string }
  | { kind: 'peer'; code: string }
  | { kind: 'retry'; delayMs: number };

export function copy(locale: Locale, key: TranslationKey): string {
  return translations[locale][key];
}

export function translate(locale: Locale, key: TranslationKey, values?: Record<string, string | number>): string {
  return Object.entries(values ?? {}).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    copy(locale, key),
  );
}

export function errorCopy(locale: Locale, code: string): string {
  return Object.entries(protocolErrors[locale]).find(([errorCode]) => errorCode === code)?.[1] ??
    (locale === 'pl' ? 'Nie udało się dołączyć do pokoju.' : 'Could not join this Room.');
}

export function peerErrorCopy(locale: Locale, code: string): string {
  return peerErrors[locale][code] ??
    (locale === 'pl'
      ? 'Wystąpił błąd połączenia. Sprawdź internet i spróbuj ponownie.'
      : 'A connection error occurred. Check your internet connection and try again.');
}

export function localizeError(locale: Locale, error: LocalizedError): string {
  if (error.kind === 'copy') return translate(locale, error.key, error.values);
  if (error.kind === 'protocol') return errorCopy(locale, error.code);
  if (error.kind === 'peer') return peerErrorCopy(locale, error.code);
  const seconds = error.delayMs / 1000;
  const category = new Intl.PluralRules(locale).select(seconds);
  const unit = category === 'one' ? 'secondUnit' : category === 'few' ? 'secondsUnit' : 'secondsUnitMany';
  return `${copy(locale, 'connectionLostRetry')} ${seconds} ${copy(locale, unit)}…`;
}

export function getBrowserLocale(language = typeof navigator === 'undefined' ? '' : navigator.language): Locale {
  return language.toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function formatQuestionCount(count: number, locale: Locale): string {
  const plural = new Intl.PluralRules(locale).select(count);
  const noun = locale === 'pl'
    ? plural === 'one' ? 'pytanie' : plural === 'few' ? 'pytania' : 'pytań'
    : count === 1 ? 'question' : 'questions';
  return `${new Intl.NumberFormat(locale).format(count)} ${noun}`;
}

/** Plural-correct "N quizzes imported" sentence (Polish has three forms). */
export function formatImportedQuizzes(count: number, locale: Locale): string {
  const n = new Intl.NumberFormat(locale).format(count);
  if (locale === 'pl') {
    const plural = new Intl.PluralRules('pl').select(count);
    return `Zaimportowano ${n} ${plural === 'one' ? 'quiz' : plural === 'few' ? 'quizy' : 'quizów'}.`;
  }
  return `${n} ${count === 1 ? 'quiz' : 'quizzes'} imported.`;
}

/** Plural-correct "N missing media files added" sentence. */
export function formatMediaFilesAdded(count: number, locale: Locale): string {
  const n = new Intl.NumberFormat(locale).format(count);
  if (locale === 'pl') {
    const plural = new Intl.PluralRules('pl').select(count);
    return `Dodano ${n} ${plural === 'one' ? 'brakujący plik' : plural === 'few' ? 'brakujące pliki' : 'brakujących plików'}.`;
  }
  return `${n} missing media ${count === 1 ? 'file' : 'files'} added.`;
}

export function formatPlayerCount(count: number, locale: Locale): string {
  const plural = new Intl.PluralRules(locale).select(count);
  const noun = locale === 'pl'
    ? plural === 'one' ? 'gracz' : plural === 'few' ? 'gracze' : 'graczy'
    : count === 1 ? 'player' : 'players';
  return `${new Intl.NumberFormat(locale).format(count)} ${noun}`;
}

export function formatTeamCount(count: number, locale: Locale): string {
  const plural = new Intl.PluralRules(locale).select(count);
  const noun = locale === 'pl'
    ? plural === 'one' ? 'drużyna' : plural === 'few' ? 'drużyny' : 'drużyn'
    : count === 1 ? 'team' : 'teams';
  return `${new Intl.NumberFormat(locale).format(count)} ${noun}`;
}
