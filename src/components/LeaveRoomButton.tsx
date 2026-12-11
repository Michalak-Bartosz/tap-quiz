import { useEffect, useState } from 'react';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

/** Leaving drops the Player's session for good, so a stray tap only arms the button; a second tap confirms. */
export function LeaveRoomButton({ app, className, icon = false }: { app: AppModel; className: string; icon?: boolean }) {
  const { leaveRoom, t } = app;
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <button type="button" className={`${className} ${armed ? 'leave-armed' : ''}`} onClick={() => (armed ? leaveRoom('library') : setArmed(true))}>
      {icon && <Icon name="logout" />} {armed ? t('leaveRoomConfirm') : t('leaveRoom')}
    </button>
  );
}
