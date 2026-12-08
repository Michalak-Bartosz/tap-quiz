import type { AppModel } from '../app/useAppModel';
import { useStickyToast } from '../ui/notify';

/** While the Room connection is not healthy, keeps a persistent toast on the in-game Player screens. */
export function PlayerConnectionBanner({ app }: { app: AppModel }) {
  const { playerConnectionState, playerConnectionStatusKey, retryPlayerConnectionManually, t } = app;
  const lost = playerConnectionState === 'disconnected';
  useStickyToast('player-connection', playerConnectionState === 'connected' ? null : {
    tone: lost ? 'error' : 'warning',
    message: t(playerConnectionStatusKey),
    action: lost ? { label: t('retryRoomConnection'), onClick: retryPlayerConnectionManually } : undefined
  });
  return null;
}
