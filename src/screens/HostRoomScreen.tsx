import { nicknameInitial } from '../game/nicknameFilter';
import { EmptyState } from '../ui/Skeleton';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { formatPlayerCount } from '../i18n';
import { HostQuestionPanel } from '../components/HostQuestionPanel';
import { hasRevealImage } from '../components/RevealImage';
import { TeamLobby } from '../components/TeamLobby';
import { LobbyButtons } from '../components/LobbyButtons';
import { RosterButton } from '../components/RosterButton';
import { questionKindOf, type RoomSnapshot } from '../domain';
import { getJudgeUrl } from '../app/roomUrl';
import type { AppModel } from '../app/useAppModel';
import { ReactionLayer } from '../components/ReactionLayer';
import { Icon } from '../ui/Icon';
import { deliveryAt } from '../round/rules';
import { ConfirmDialog, useNotify, useStickyToast } from '../ui/notify';

export function HostRoomScreen({ app, snapshot }: { app: AppModel; snapshot: RoomSnapshot }) {
  const { autoEndMs, buttons, judgeBuzz, retargetSingle, answerAloud, nominateFor, advanceHost, approveJoin, rejectJoin, balanceTeams, canStartAfterPreload, connectedPlayersCount, copyRoomLink, shareRoomLink, copyState, countdown, editQuiz, endAudioClip, endHostRoom, finishRound, togglePause, hostRef, hostRuntime, kickPlayer, locale, markAudioClipStarted, mediaPreload, mediaPreloadKey, mediaPreloadQuestions, missingMediaQuestions, movePlayerToTeam, peerError, peerErrorMessage, peerStatus, peerStatusKey, reactions, retryHosting, roomId, roomUrl, selectedQuiz, setMediaPreload, setShowIndividualStandings, showIndividualStandings, startQuestion, t } = app;
  const notify = useNotify();
  // The judge helps with spoken questions, and with the buzzer answers of Players who have no phone to tap them on.
  const buttonOnly = snapshot.players.some((person) => person.noPhone);
  const hasSpokenQuestions = snapshot.quiz.questions.some((question, index) => questionKindOf(question) === 'ORAL' || (buttonOnly && deliveryAt(snapshot, index) === 'buzzer'));
  const activeQuestion = snapshot.quiz.questions[snapshot.questionIndex];
  const currentMedia = Boolean(activeQuestion?.imageUrl || activeQuestion?.audioSourceType);
  const [pendingAction, setPendingAction] = useState<{ type: 'close' } | { type: 'kick'; id: string } | null>(null);
  const requestClose = () => {
    if (snapshot.phase === 'LOBBY' && snapshot.players.length === 0) endHostRoom(true);
    else setPendingAction({ type: 'close' });
  };
  // Removing a player in the lobby is harmless (they can rejoin); once the game runs it is final.
  const requestKick = (id: string) => {
    if (snapshot.phase === 'LOBBY') kickPlayer(id);
    else setPendingAction({ type: 'kick', id });
  };
  const kickTarget = pendingAction?.type === 'kick' ? snapshot.players.find((person) => person.id === pendingAction.id) : undefined;
  const confirmTitle = pendingAction?.type === 'close' ? t('confirmCloseTitle') : kickTarget ? t('confirmKickTitle', { name: kickTarget.nickname }) : '';
  const confirmBody = pendingAction?.type === 'close' ? t('confirmCloseBody') : t('confirmKickBody');
  const runPendingAction = () => {
    if (pendingAction?.type === 'close') endHostRoom(true);
    else if (pendingAction?.type === 'kick') kickPlayer(pendingAction.id);
    setPendingAction(null);
  };
  // Status the Host must notice are toasts, so they stay visible however far the page is scrolled.
  // Physical buttons that dropped out mid-game: the lobby says so in its own row.
  const playing = snapshot.phase === 'QUESTION_ACTIVE' || snapshot.phase === 'ROUND_SUMMARY';
  useStickyToast('host-buttons-lost', playing && buttons.down && snapshot.players.some((person) => person.button) ? {
    tone: 'warning', message: t('buttonsLostInGame'), detail: t(buttonOnly ? 'buttonsLostOnlyDetail' : 'buttonsLostDetail'),
    action: { label: t('connectButtons'), onClick: buttons.connect },
  } : null);
  const manyPlayers = snapshot.players.filter((person) => person.connected).length > 20;
  useStickyToast('host-peer-error', peerError ? {
    tone: 'error', message: peerErrorMessage, detail: t('retryHostingHint'), action: { label: t('retryHosting'), onClick: retryHosting }
  } : null);
  useEffect(() => {
    if (manyPlayers) notify.show({ id: 'host-many-players', tone: 'warning', message: t('moreThan20Players'), duration: 10000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manyPlayers, notify]);
  // Only the lobby gates the start on preloading; mid-game the upcoming clips are preloaded quietly and a failed one reports itself when its question comes.
  const preloadFailed = snapshot.phase === 'LOBBY' && mediaPreload.status === 'error' && mediaPreload.key === mediaPreloadKey && !mediaPreload.continueAnyway;
  const canShareLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return (
    <main className={`page host-room-page ${snapshot.phase === 'QUESTION_ACTIVE' && (currentMedia) ? 'host-room-media' : ''} ${snapshot.phase === 'ROUND_SUMMARY' && activeQuestion && hasRevealImage(activeQuestion) ? 'host-room-reveal' : ''}`}>
      <div className="room-heading">
        <div><p className="eyebrow">{snapshot.phase === 'LOBBY' ? t('roomOpen') : `${t('questionOf')} ${snapshot.questionIndex + 1} / ${snapshot.quiz.questions.length}`}</p><h1>{snapshot.phase === 'LOBBY' ? t('bringPeopleIn') : snapshot.phase === 'QUESTION_ACTIVE' ? t('roomPlaying') : t('roundLanded')}</h1></div>
        <button className="button button-quiet button-quiet-danger" onClick={requestClose}><Icon name="logout" /> {t('closeRoom')}</button>
      </div>
      {pendingAction && (pendingAction.type === 'close' || kickTarget) && (
        <ConfirmDialog tone="danger" title={confirmTitle} body={confirmBody} cancelLabel={t('confirmCancel')}
          confirmLabel={pendingAction.type === 'close' ? t('closeRoom') : t('kickPlayer')}
          onCancel={() => setPendingAction(null)} onConfirm={runPendingAction} />
      )}
      <div className={`room-layout ${snapshot.phase === 'LOBBY' ? '' : 'room-layout-playing'}`}>
        {snapshot.phase === 'LOBBY' && <section className="panel invite-panel">
          <div className="panel-title">
            <span className="secure-pill" data-status={peerStatus} role="status" title={t('peerSignalStatus')}
              aria-label={`${t('peerSignalStatus')}: ${t(peerStatusKey)}`}>
              <span className="secure-dot" /> {t(peerStatusKey)}
            </span>
            <span className="mono room-code">{t('roomId')} · {roomId.slice(0, 8).toUpperCase()}</span>
          </div>
          <h2>{t('scanToJoin')}</h2>
          <p>{t('cameraInstruction')}</p>
          <div className="qr-wrap">{roomUrl && <QRCodeSVG role="img" aria-label={t('qrAlt')} value={roomUrl} size={196} bgColor="transparent" fgColor="currentColor" level="H" includeMargin />}</div>
          <label className="share-link">{t('roomLink')}<input className="link-field" readOnly value={roomUrl} onFocus={(event) => event.target.select()} /></label>
          <div className="invite-actions">
            <button className="button button-quiet" onClick={() => void copyRoomLink()}><Icon name="copy" /> {t(copyState === 'copy' ? 'copyLink' : copyState === 'copied' ? 'copied' : 'selectCopyLink')}</button>
            {canShareLink && <button className="button button-quiet" onClick={() => void shareRoomLink()}><Icon name="share" /> {t('shareLink')}</button>}
          </div>
          <p className="small-note">{t('roomLinkHint')}</p>
          {hasSpokenQuestions && hostRuntime && <div className="judge-invite">
            <h3>{t('judgeLinkTitle')}</h3>
            <p className="small-note">{t('judgeLinkHint')}</p>
            <input className="link-field" readOnly aria-label={t('judgeLinkTitle')} value={getJudgeUrl(roomUrl, hostRuntime.judgeToken)} onFocus={(event) => event.target.select()} />
            <button className="button button-quiet button-wide" onClick={() => void navigator.clipboard?.writeText(getJudgeUrl(roomUrl, hostRuntime.judgeToken)).catch(() => undefined)}><Icon name="copy" /> {t('judgeCopyLink')}</button>
          </div>}
        </section>}
        <section className="panel roster-panel">
          {/* Floats over the roster only, so it never covers the QR code or the room link. */}
          {snapshot.phase === 'LOBBY' && <ReactionLayer reactions={reactions} contained />}
          {(snapshot.pendingJoins?.length ?? 0) > 0 && <div className="pending-joins" role="region" aria-label={t('pendingJoinsTitle')}>
            <div className="pending-joins-head"><h3>{t('pendingJoinsTitle')} ({snapshot.pendingJoins?.length})</h3>
              {(snapshot.pendingJoins?.length ?? 0) > 1 && <button className="text-button" onClick={() => snapshot.pendingJoins?.forEach((person) => approveJoin(person.id))}>{t('approveAllJoins')}</button>}</div>
            {snapshot.pendingJoins?.map((person) => <div className="pending-join" key={person.id}>
              <strong>{person.nickname}</strong>
              <button className="button button-quiet" onClick={() => rejectJoin(person.id)}>{t('rejectJoin')}</button>
              <button className="button button-primary" onClick={() => approveJoin(person.id)}>{t('approveJoin')}</button>
            </div>)}
          </div>}
          {snapshot.options && snapshot.players.length >= snapshot.options.maxPlayers && <p className="limit-note" role="status">{t('playerLimitReached', { count: snapshot.options.maxPlayers })}</p>}
          {snapshot.phase === 'LOBBY' && <div className="roster-head"><div><p className="eyebrow">{snapshot.players.length ? t('yourLineup') : t('roomRoster')}</p><h2>{formatPlayerCount(snapshot.players.length, locale)}</h2></div><span className="player-count" data-has-connected={connectedPlayersCount > 0}
            aria-label={t('connectedPlayersCount', { count: connectedPlayersCount })}
            title={t('connectedPlayersCount', { count: connectedPlayersCount })} role="img">
            {connectedPlayersCount > 0 ? (
              <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
                <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8" />
              </svg>
            ) : (
              <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8M4 4l16 16" />
              </svg>
            )}
            <span>{connectedPlayersCount}</span>
          </span></div>}
          {snapshot.phase === 'LOBBY' && <LobbyButtons buttons={buttons} snapshot={snapshot} t={t} />}
          {snapshot.phase !== 'LOBBY' ? null : snapshot.players.length === 0 ? <EmptyState className="empty-roster" icon="person" title={t('quietRoom')} hint={t('playersPopUp')} /> : (
            snapshot.teamMode ? <TeamLobby players={snapshot.players} teams={snapshot.teams} locale={locale} t={t} buttons={buttons} onMove={movePlayerToTeam} onKick={kickPlayer} /> : (
            <div className="player-list">{snapshot.players.map((person, index) => {
              const team = snapshot.teams.find((candidate) => candidate.id === person.teamId);
              return (
                <div key={person.id} className="roster-player">
                  <span className={`avatar avatar-${index % 5}`} style={team ? { backgroundColor: team.color } : undefined}>
                    {nicknameInitial(person.nickname)}
                  </span>
                  <RosterButton person={person} buttons={buttons} t={t} />
                  <span className="connection-state">{person.connected ? <><Icon name="dot" size="1em" /> {t('here')}</> : <><Icon name="dotOutline" size="1em" /> {t('away')}</>}</span>
                  {snapshot.phase === 'LOBBY' && <button className="icon-button danger" aria-label={`${t('kickPlayer')}: ${person.nickname}`} title={t('kickPlayer')} onClick={() => kickPlayer(person.id)}><Icon name="personRemove" /></button>}
                </div>
              );
            })}</div>
            )
          )}
          {snapshot.phase === 'LOBBY' ? <div className="lobby-start">
            {snapshot.teamMode && snapshot.players.length > 0 && <div className="team-control-row"><button className="button button-quiet" onClick={() => balanceTeams(false)}>{t('balanceTeams')}</button><button className="button button-quiet" onClick={() => balanceTeams(true)}>{t('shuffleTeams')}</button></div>}
            {missingMediaQuestions.length > 0 && <div className="room-warning">{t(missingMediaQuestions.length === 1 ? 'missingUploadedMedia' : 'missingUploadedMediaPlural')} {missingMediaQuestions.join(', ')}.<button className="text-button" onClick={() => editQuiz(selectedQuiz)}>{t('fixInEditor')}</button></div>}
            {/* Inline, next to Start game: a toast in the top corner sat over the Close Room button. */}
            {preloadFailed && <div className="room-warning" role="status">{t('preloadFailed')} {mediaPreload.failedQuestion}.<button className="text-button" onClick={() => setMediaPreload((current) => ({ ...current, continueAnyway: true }))}>{t('continueDespiteError')}</button></div>}
            {mediaPreloadQuestions.length > 0 && mediaPreload.key === mediaPreloadKey && mediaPreload.status === 'loading' &&
              <p className="small-note">{t('preparingClips')}</p>}
            <p>{snapshot.players.length ? t('everyoneHere') : t('startReady')}</p>
            <button className="button button-primary button-wide" disabled={!snapshot.players.length || !canStartAfterPreload} onClick={() => startQuestion(missingMediaQuestions.length > 0)}>{t('startGame')}{missingMediaQuestions.length > 0 ? ` ${t('skipMissingMedia')}` : ''} <Icon name="arrowForward" /></button>
          </div> : (
            <HostQuestionPanel snapshot={snapshot} countdown={countdown} autoEndMs={autoEndMs} autoPlay={!hostRuntime?.suppressAutoplay}
              showIndividualStandings={showIndividualStandings} onToggleStandings={() => setShowIndividualStandings((value) => !value)}
              onEnd={() => hostRef.current && finishRound(hostRef.current)} onPause={togglePause} onAdvance={advanceHost} onKick={requestKick}
              onMoveTeam={movePlayerToTeam} onBalanceTeams={balanceTeams} onClipStarted={markAudioClipStarted}
              onClipEnded={endAudioClip} onSkipAudio={endAudioClip} onJudge={judgeBuzz} onRetarget={retargetSingle} onSpoken={answerAloud} onNominate={nominateFor} locale={locale} />
          )}
        </section>
      </div>
    </main>
  );
}
