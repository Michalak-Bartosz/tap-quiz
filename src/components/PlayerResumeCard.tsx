import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

/** A Player session that survived a closed tab: offered quietly in the library, never forced as the start screen. */
export function PlayerResumeCard({ app }: { app: AppModel }) {
  const { connectPlayer, leaveRoom, reconnectAttemptsRef, savedPlayerAtStart, setScreen, t } = app;
  if (!savedPlayerAtStart?.token || savedPlayerAtStart.finalPodiumSnapshot) return null;
  const title = savedPlayerAtStart.playerSnapshot?.quiz.title ?? t('reconnectRoomHint');
  return (
    <div className="resume-banner player-resume-card">
      <div className="resume-room-info"><Icon name="refresh" /><div><strong>{t('savedGame')}</strong><small>{title}</small></div></div>
      <div className="resume-actions">
        <button className="button button-primary" onClick={() => { reconnectAttemptsRef.current = 0; setScreen('join'); void connectPlayer(); }}>
          {t('returnToRoom')} <Icon name="arrowForward" />
        </button>
        <button className="text-button danger" onClick={() => leaveRoom('library')}>{t('leave')}</button>
      </div>
    </div>
  );
}
