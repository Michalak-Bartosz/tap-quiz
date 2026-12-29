import { useCallback, useEffect, useRef, useState } from 'react';
import { setSoundEnabled as setSfxEnabled } from '../../audio/sfx';
import { getBrowserLocale, isLocaleLoaded, loadLocale, translate, type Locale, type TranslationKey } from '../../i18n';
import { SETTINGS_KEY } from '../constants';
import { readSettings } from '../storage';
import { useMediaQuery } from '../useMediaQuery';

/** User preferences (theme, language, projector mode, haptics, sound); persisted to localStorage and applied to the document. */
export function useSettingsState() {
  // Until somebody picks a theme, the app follows the system, also when that changes (night mode switching on).
  const [chosenTheme, setTheme] = useState(() => readSettings().theme);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = chosenTheme ?? (systemDark ? 'dark' : 'light');
  // A saved language whose table failed to load starts in English; `localeFailure` lets the app say so once.
  const [locale, setLocaleNow] = useState<Locale>(() => { const wanted = readSettings().locale ?? getBrowserLocale(); return isLocaleLoaded(wanted) ? wanted : 'en'; });
  const [localeFailure, setLocaleFailure] = useState<{ attempt: number } | null>(() => (isLocaleLoaded(readSettings().locale ?? getBrowserLocale()) ? null : { attempt: 0 }));
  const [projectorMode, setProjectorMode] = useState(() => readSettings().projectorMode === true);
  const [hapticsEnabled, setHapticsEnabled] = useState(() => readSettings().hapticsEnabled !== false);
  const [soundEnabled, setSoundEnabled] = useState(() => readSettings().soundEnabled !== false);
  /** Switches language once its table has loaded, so the screen never shows the old language's keys half-translated. */
  const wantedLocale = useRef<Locale>(locale);
  const setLocale = (next: Locale) => {
    wantedLocale.current = next;
    // Another language may have been chosen while this table was on its way: the last choice counts.
    loadLocale(next).then(
      () => { if (wantedLocale.current === next) setLocaleNow(next); },
      () => { if (wantedLocale.current === next) setLocaleFailure((previous) => ({ attempt: (previous?.attempt ?? 0) + 1 })); },
    );
  };
  // The same function until the language changes: what is derived from it (the check of a pasted AI reply) is not redone on every render.
  const t = useCallback((key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values), [locale]);

  /** What this tab last stored: only what it changed since is written, so another tab's choices stay. */
  const stored = useRef<Record<string, unknown> | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121413' : '#faf9f7');
    document.documentElement.lang = locale;
    const mine = { theme: chosenTheme, locale, hapticsEnabled, soundEnabled, projectorMode };
    const before = stored.current;
    const changed = before ? Object.fromEntries(Object.entries(mine).filter(([key, value]) => before[key] !== value)) : mine;
    stored.current = mine;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), ...changed }));
    setSfxEnabled(soundEnabled);
  }, [theme, chosenTheme, locale, hapticsEnabled, soundEnabled, projectorMode]);

  return { theme, setTheme, locale, setLocale, localeFailure, projectorMode, setProjectorMode, hapticsEnabled, setHapticsEnabled, soundEnabled, setSoundEnabled, t };
}
