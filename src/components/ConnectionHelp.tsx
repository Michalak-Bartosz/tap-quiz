import { Icon } from '../ui/Icon';
import { connectionHelpUrl } from '../net/connectionHelp';
import type { Locale } from '../i18n';

/** Link to the troubleshooting guide, shown next to a connection error. */
export function ConnectionHelp({ locale, label }: { locale: Locale; label: string }) {
  return (
    <a className="connection-help" href={connectionHelpUrl(locale)} target="_blank" rel="noopener noreferrer">
      {label} <Icon name="arrowOutward" />
    </a>
  );
}
