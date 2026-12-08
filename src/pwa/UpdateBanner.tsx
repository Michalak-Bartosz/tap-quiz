import type { PwaState } from './usePwa';
import { Icon } from '../ui/Icon';

type Props = { pwa: PwaState; t: (key: 'updateAvailable' | 'updateReload' | 'dismiss') => string };

/** Shown when a new version has been downloaded; reloading is the user's choice so a running game is never interrupted. */
export function UpdateBanner({ pwa, t }: Props) {
  if (!pwa.updateReady) return null;
  return (
    <div className="update-banner" role="status">
      <span>{t('updateAvailable')}</span>
      <button type="button" className="button button-primary" onClick={pwa.applyUpdate}>{t('updateReload')}</button>
      <button type="button" className="text-button" onClick={pwa.dismissUpdate} aria-label={t('dismiss')}><Icon name="close" /></button>
    </div>
  );
}
