import { useEffect, useState } from 'react';
import { setSoundEnabled as setSfxEnabled } from '../../audio/sfx';
import { getBrowserLocale, loadLocale, translate, type Locale, type TranslationKey } from '../../i18n';
import { SETTINGS_KEY } from '../constants';
import { getInitialTheme, readSettings } from '../storage';

/** User preferences (theme, language, projector mode, haptics, sound); persisted to localStorage and applied to the document. */
export function useSettingsState() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [locale, setLocaleNow] = useState<Locale>(() => readSettings().locale ?? getBrowserLocale());
  const [projectorMode, setProjectorMode] = useState(() => readSettings().projectorMode === true);
  const [hapticsEnabled, setHapticsEnabled] = useState(() => readSettings().hapticsEnabled !== false);
  const [soundEnabled, setSoundEnabled] = useState(() => readSettings().soundEnabled !== false);
  /** Switches language once its table has loaded, so the screen never shows the old language's keys half-translated. */
  const setLocale = (next: Locale) => { void loadLocale(next).then(() => setLocaleNow(next)); };
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121413' : '#faf9f7');
    document.documentElement.lang = locale;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), theme, locale, hapticsEnabled, soundEnabled, projectorMode }));
    setSfxEnabled(soundEnabled);
  }, [theme, locale, hapticsEnabled, soundEnabled, projectorMode]);

  return { theme, setTheme, locale, setLocale, projectorMode, setProjectorMode, hapticsEnabled, setHapticsEnabled, soundEnabled, setSoundEnabled, t };
}
