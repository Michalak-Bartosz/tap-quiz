/**
 * Declares one copy module: English and Polish side by side. TypeScript requires the Polish table to have
 * exactly the keys of the English one, so a missing or misspelled translation fails the type check.
 */
export interface CopyModule<E extends Record<string, string>> {
  readonly en: E;
  readonly pl: Record<keyof E, string>;
}

export function defineCopy<const E extends Record<string, string>>(en: E, pl: Record<keyof E, string>): CopyModule<E> {
  return { en, pl };
}
