/** Wording that must work when no language table has loaded: shown by the error boundary and the language-load notice. */
export type BuiltinLocale = 'en' | 'pl';

const copy = {
  en: {
    screenTitle: 'This screen could not be loaded',
    screenHint: 'The connection may have dropped, or the app was just updated. Your data is safe.',
    crashTitle: 'Something went wrong',
    crashHint: 'Your data is safe. Try again, or reload the page.',
    retry: 'Try again',
    reload: 'Reload page',
    localeFailed: 'Could not load that language. Check your connection and try again.',
  },
  pl: {
    screenTitle: 'Nie udało się wczytać tego ekranu',
    screenHint: 'Mogło zniknąć połączenie albo aplikacja właśnie się zaktualizowała. Twoje dane są bezpieczne.',
    crashTitle: 'Coś poszło nie tak',
    crashHint: 'Twoje dane są bezpieczne. Spróbuj ponownie albo odśwież stronę.',
    retry: 'Spróbuj ponownie',
    reload: 'Odśwież stronę',
    localeFailed: 'Nie udało się wczytać tego języka. Sprawdź połączenie i spróbuj ponownie.',
  },
} as const;

export type BuiltinKey = keyof (typeof copy)['en'];

/** The page's language as far as it is known without any table: the saved choice (via <html lang>), else the browser's. */
export function builtinLocale(): BuiltinLocale {
  const lang = document.documentElement.lang || navigator.language || 'en';
  return lang.toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function builtinCopy(key: BuiltinKey, locale: BuiltinLocale = builtinLocale()): string {
  return copy[locale][key];
}
