import { type Locale } from '../i18n';


export function LanguageToggle({ locale, label, onChange }: {
  locale: Locale;
  label: string;
  onChange: (locale: Locale) => void;
}) {
  return (
    <div className="language-toggle" role="group" aria-label={label}>
      <button type="button" className="language-option" aria-label="EN – English"
        aria-pressed={locale === 'en'} onClick={() => onChange('en')}>EN</button>
      <button type="button" className="language-option" aria-label="PL – Polski"
        aria-pressed={locale === 'pl'} onClick={() => onChange('pl')}>PL</button>
    </div>
  );
}
