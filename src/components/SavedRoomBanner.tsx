import { formatPlayerCount } from '../i18n';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function SavedRoomInfo({ app }: { app: AppModel }) {
  const { locale, otherTabActive, peerError, peerErrorMessage, savedHostSession, t } = app;
  if (!savedHostSession) return null;
  return (
    <>
      <div className="resume-room-info"><span>↻</span><div><strong>{t('roomInProgress')}</strong><small>{savedHostSession.snapshot.quiz.title} · {formatPlayerCount(savedHostSession.snapshot.players.length, locale)}</small></div></div>
      {otherTabActive && <small className="resume-error" role="status">{t('passiveHostTab')}</small>}
      {peerError && <small className="resume-error" role="alert">{peerErrorMessage}</small>}
    </>
  );
}

export function SavedRoomBanner({ app }: { app: AppModel }) {
  const { beginHostRoom, closeSavedHostRoom, hostBusy, isPeerRateLimited, locale, otherTabActive, peerError, savedHostSession, t } = app;
  if (!savedHostSession) return null;
  return (
    <div className="resume-banner">
      <SavedRoomInfo app={app} />
      <div className="resume-actions">
        <button className="button button-primary" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
          {hostBusy ? (locale === 'pl' ? 'Ponowne łączenie…' : 'Reconnecting…') : `${t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')} <Icon name="arrowForward" />`}
        </button>
        <button className="text-button danger" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
      </div>
    </div>
  );
}
