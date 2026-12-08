import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

/** Shown on the in-game Player screens only while the Room connection is not healthy. */
export function PlayerConnectionBanner({ app }: { app: AppModel }) {
  const { playerConnectionState, playerConnectionStatusKey, retryPlayerConnectionManually, t } = app;
  if (playerConnectionState === 'connected') return null;
  const lost = playerConnectionState === 'disconnected';
  return (
    <div className="player-offline-banner" data-status={playerConnectionState} role="status">
      <Icon name={lost ? 'wifiOff' : 'refresh'} size="1.1em" className={lost ? undefined : 'spin'} />
      <span>{t(playerConnectionStatusKey)}</span>
      {lost && <button type="button" className="text-button" onClick={retryPlayerConnectionManually}>{t('retryRoomConnection')}</button>}
    </div>
  );
}
