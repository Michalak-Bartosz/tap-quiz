import { useEffect, useState } from 'react';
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
  const setLocale = (next: Locale) => {
    loadLocale(next).then(() => setLocaleNow(next), () => setLocaleFailure((previous) => ({ attempt: (previous?.attempt ?? 0) + 1 })));
  };
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121413' : '#faf9f7');
    document.documentElement.lang = locale;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), theme: chosenTheme, locale, hapticsEnabled, soundEnabled, projectorMode }));
    setSfxEnabled(soundEnabled);
  }, [theme, chosenTheme, locale, hapticsEnabled, soundEnabled, projectorMode]);

  return { theme, setTheme, locale, setLocale, localeFailure, projectorMode, setProjectorMode, hapticsEnabled, setHapticsEnabled, soundEnabled, setSoundEnabled, t };
}
