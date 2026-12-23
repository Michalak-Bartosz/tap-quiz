import type { AppModel } from '../app/useAppModel';
import { useStickyToast } from '../ui/notify';

/**
 * While the Room connection is not healthy, keeps a persistent toast on the in-game Player screens.
 * A screen with answer controls already says "reconnecting, answers are locked" (`lockShown`), so there the toast only
 * appears once the connection is given up and it carries the retry button.
 */
export function PlayerConnectionBanner({ app, lockShown = false }: { app: AppModel; lockShown?: boolean }) {
  const { playerConnectionState, playerConnectionStatusKey, retryPlayerConnectionManually, t } = app;
  const replaced = playerConnectionState === 'replaced';
  const lost = replaced || playerConnectionState === 'disconnected';
  useStickyToast('player-connection', playerConnectionState === 'connected' || (lockShown && !lost) ? null : {
    tone: lost ? 'error' : 'warning',
    message: t(playerConnectionStatusKey),
    action: lost ? { label: t(replaced ? 'playInThisTab' : 'retryRoomConnection'), onClick: retryPlayerConnectionManually } : undefined
  });
  return null;
}
