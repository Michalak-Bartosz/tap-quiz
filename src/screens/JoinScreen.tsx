import { Suspense, useEffect, useRef, useState } from 'react';
import { readSavedPlayer } from '../app/storage';
import type { AppModel } from '../app/useAppModel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { BackAction } from '../ui/overlayStack';
import { ConnectionHelp } from '../components/ConnectionHelp';
import { hasConnectionHelp } from '../net/connectionHelp';
import { TeamSelector } from '../components/TeamSelector';
import { lazyScreen } from '../chunks/lazyScreen';
import { useHasCamera } from '../player/scan/useHasCamera';

// The code reader is loaded only by those who scan.
const QrScannerDialog = lazyScreen(() => import('../components/QrScannerDialog'), 'QrScannerDialog');

export function JoinScreen({ app }: { app: AppModel }) {
  const { cancelConnect, connectPlayer, joinError, joinErrorMessage, joinInfo, joinRoomId, joinTeamCounts, joinTeams, leaveRoom, nickname, joinPending, playerBusy, playerError, playerErrorMessage, reconnectAttemptsRef, roomCodeInput, savedPlayerAtStart, locale, selectedTeamId, setJoinError, setNickname, setPlayerError, setRoomCodeInput, setScreen, setSelectedTeamId, setShowRoomCodeInput, showRoomCodeInput, snapshot, submitJoin, t } = app;
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const joinRef = useRef<HTMLButtonElement>(null);
  // After a scan the next step takes the focus, once the dialog is gone and has given the focus back.
  useEffect(() => {
    if (!scanned) return;
    (nameRef.current?.value ? joinRef : nameRef).current?.focus();
    setScanned(false);
  }, [scanned]);
  const fillScannedLink = (link: string) => {
    setRoomCodeInput(link);
    setJoinError(null);
    setScanning(false);
    setScanned(true);
  };
  // The invite stays known after the first click: the link leaves the address bar, the pending session keeps it.
  const inviteKnown = Boolean(joinRoomId) || savedPlayerAtStart?.pendingJoin === true;
  // The saved game of this invite (or of any, when none was opened), offered on a card above the form.
  const resume = savedPlayerAtStart?.token && (!joinRoomId || savedPlayerAtStart.roomId === joinRoomId) ? savedPlayerAtStart : null;
  // While it reconnects, its card says so; the form below is not joining anything.
  const joining = playerBusy && !resume;
  // Connecting and waiting for the Host can both be given up. A join that never got a token is withdrawn; a saved game stays
  // for the resume card.
  const back = () => {
    if (savedPlayerAtStart && !savedPlayerAtStart.token) return leaveRoom('library');
    cancelConnect();
    setPlayerError(null);
    setScreen('library');
  };
  const askLink = showRoomCodeInput || !inviteKnown;
  // Scanning brings a link, so it is offered where one is asked for.
  const canScan = useHasCamera(askLink);
  useEffect(() => { if (canScan) QrScannerDialog.preload(); }, [canScan]);
  // The Host ended the Room before the game was over: there is nothing left to join, so no form is offered.
  const closed = playerError?.kind === 'protocol' && playerError.code === 'HOST_ENDED_EARLY';
  // A link or QR code that works needs only a name. The way out and the way to another link appear when something is off.
  const plainInvite = inviteKnown && !showRoomCodeInput && !resume && !joinError && !playerError && joinTeams.length === 0;
  return (
    <main className="player-page join-page">
      {/* The browser's Back does the same, so a connection cannot go on behind the library and pull the Player back in. */}
      <BackAction onBack={back} />
      {!plainInvite && !closed && <BackLink label={t('backToLibrary')} onClick={back} />}
      <div className="join-card panel">
        <span className="player-illustration" aria-hidden="true"><Icon name="sparkle" size="1em" /></span>
        <header className="join-head">
          {inviteKnown && !closed && <p className="eyebrow">{t('invited')}</p>}
          <h1>{t(closed ? 'gameOverTitle' : 'joinTitle')}</h1>
          <p className="lede" role={closed ? 'alert' : undefined}>{closed ? playerErrorMessage : t('joinSubtitle')}</p>
        </header>
        {closed ? <>
          <p>{t('gameOverHint')}</p>
          <button type="button" className="button button-primary button-wide" onClick={back}>{t('backToLibrary')}</button>
        </> : <>
          {(joinInfo.title || joinInfo.teamMode !== undefined) && <div className="join-room-info">
            {joinInfo.title && <strong>{joinInfo.title}</strong>}
            {joinInfo.teamMode !== undefined && <span>{t(joinInfo.teamMode ? 'teamMode' : 'soloMode')}</span>}
          </div>}
          {resume && <div className="resume-banner player-resume">
              <div><strong>{t('savedGame')}</strong><small>{snapshot && 'self' in snapshot ? snapshot.quiz.title : resume.playerSnapshot?.quiz.title ?? t('reconnectRoomHint')}</small></div>
              <button className="button button-primary" disabled={playerBusy} onClick={() => { reconnectAttemptsRef.current = 0; void connectPlayer(); }}>{playerBusy ? t('reconnecting') : t('resumeGame')}</button>
              <button className="text-button danger" onClick={() => leaveRoom('library')}>{t('leave')}</button>
          </div>}
          {playerError && !(joinError && joinErrorMessage === playerErrorMessage) && <div className="inline-alert" role="alert">{playerErrorMessage}</div>}
          <form onSubmit={submitJoin}>
            {canScan && <button type="button" className="button button-quiet" disabled={playerBusy} onClick={() => setScanning(true)}><Icon name="qr" /> {t('scanQr')}</button>}
            {askLink && <label>{t('roomCodeOrLink')}<input autoFocus autoCapitalize="off" autoComplete="url" spellCheck={false} value={roomCodeInput}
                onChange={(event) => { setRoomCodeInput(event.target.value); setJoinError(null); }} placeholder={t('roomCodePlaceholder')} />
                <small className="small-note">{t('roomCodeHelp')}</small>
              </label>}
            <label>{t('yourName')}<input ref={nameRef} autoComplete="nickname" autoFocus={!askLink} maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder={t('nicknamePlaceholder')} />
              <small className="small-note nickname-counter">{nickname.length} / 20</small></label>
            {joinTeams.length > 0 && <>
              <div className="field-group"><span id="join-team-label">{t('chooseTeam')}</span><TeamSelector labelledBy="join-team-label" required locale={locale} teams={joinTeams} value={selectedTeamId} label={t('chooseTeam')}
                counts={joinTeamCounts} onChange={setSelectedTeamId} /></div>
              <small className="small-note">{t('chooseTeamPrompt')}</small>
            </>}
            {joinTeams.length === 0 && joinInfo.teamMode === true && <small className="small-note">{t('teamPickNext')}</small>}
            {joinError && <p className="form-error" role="alert">{joinErrorMessage}</p>}
            {hasConnectionHelp(joinError) && <ConnectionHelp locale={locale} label={t('connectionHelpLink')} />}
            <button ref={joinRef} className="button button-primary button-wide" disabled={playerBusy || (joinTeams.length > 0 && !selectedTeamId) || (!joinRoomId && !readSavedPlayer() && !roomCodeInput.trim())}>{joining ? <><span className="spinner" /> {joinPending ? t('joinAwaitingApproval') : t('joining')}</> : <>{t('joinRoom')} <Icon name="arrowForward" /></>}</button>
            {plainInvite && joining && <button type="button" className="text-button" onClick={back}>{t('cancel')}</button>}
            {inviteKnown && !showRoomCodeInput && (joinError || playerError) && <button type="button" className="text-button" onClick={() => setShowRoomCodeInput(true)}>{t('enterRoomCode')}</button>}
          </form>
          <p className="small-note">{t('noSignup')}</p>
          {scanning && <Suspense fallback={null}><QrScannerDialog t={t} onFound={fillScannedLink} onClose={() => setScanning(false)} /></Suspense>}
        </>}
      </div>
    </main>
  );
}
