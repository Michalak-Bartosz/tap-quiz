import { useState } from 'react';
import { formatPlayerCount } from '../i18n';
import type { AppModel } from '../app/useAppModel';
import { readSavedHostSession } from '../app/storage';
import { closesWithoutAsking } from '../host/hostRoomState';
import { Icon } from '../ui/Icon';
import { ConfirmDialog } from '../ui/notify';

export function SavedRoomInfo({ app }: { app: AppModel }) {
  const { locale, otherTabActive, peerError, peerErrorMessage, savedHostSession, t } = app;
  if (!savedHostSession) return null;
  return (
    <>
      <div className="resume-room-info"><Icon name="refresh" /><div><strong>{t('roomInProgress')}</strong><small>{savedHostSession.snapshot.quiz.title} · {formatPlayerCount(savedHostSession.snapshot.players.length, locale)}</small></div></div>
      {otherTabActive && <small className="resume-error" role="status">{t('passiveHostTab')}</small>}
      {peerError && <small className="resume-error" role="alert">{peerErrorMessage}</small>}
    </>
  );
}

/** "Close Room" of a saved Room: it asks first, as the Room itself does, unless nobody would lose anything. */
export function CloseSavedRoomButton({ app, className }: { app: AppModel; className: string }) {
  const { closeSavedHostRoom, hostBusy, t } = app;
  const [asking, setAsking] = useState(false);
  const request = () => {
    // Read now: another tab may have let Players in since this one loaded the Room.
    const saved = readSavedHostSession();
    if (saved && !closesWithoutAsking(saved.snapshot)) setAsking(true);
    else closeSavedHostRoom();
  };
  return (
    <>
      <button type="button" className={className} disabled={hostBusy} onClick={request}>{t('closeRoom')}</button>
      {asking && <ConfirmDialog tone="danger" title={t('confirmCloseTitle')} body={t('confirmCloseBody')} cancelLabel={t('confirmCancel')} confirmLabel={t('closeRoom')}
        onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); closeSavedHostRoom(); }} />}
    </>
  );
}

export function SavedRoomBanner({ app }: { app: AppModel }) {
  const { beginHostRoom, hostBusy, otherTabActive, peerError, savedHostSession, t } = app;
  if (!savedHostSession) return null;
  return (
    <div className="resume-banner">
      <SavedRoomInfo app={app} />
      <div className="resume-actions">
        <button className="button button-primary" disabled={hostBusy} onClick={() => void beginHostRoom(savedHostSession)}>
          {hostBusy ? t('reconnecting') : <>{t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')} <Icon name="arrowForward" /></>}
        </button>
        <CloseSavedRoomButton app={app} className="text-button danger" />
      </div>
    </div>
  );
}
