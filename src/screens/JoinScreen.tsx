import { teamLabel } from '../i18n/teamNames';
import { clearPlayerSession, readSavedPlayer } from '../app/storage';
import { clearRoomAccessFromUrl } from '../app/roomUrl';
import type { AppModel } from '../app/useAppModel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { ConnectionHelp } from '../components/ConnectionHelp';
import { hasConnectionHelp } from '../net/connectionHelp';
import { Select } from '../ui/Select';

export function JoinScreen({ app }: { app: AppModel }) {
  const { connectPlayer, joinError, joinErrorMessage, joinInfo, joinRoomId, joinTeamCounts, joinTeams, leaveRoom, minimumTeamSize, nickname, joinPending, playerBusy, playerError, playerErrorMessage, reconnectAttemptsRef, roomCodeInput, savedPlayerAtStart, locale, selectedTeamId, setJoinError, setNickname, setRoomCodeInput, setSavedPlayerAtStart, setScreen, setSelectedTeamId, setShowRoomCodeInput, showRoomCodeInput, snapshot, submitJoin, t } = app;
  // The invite stays known after the first click: the link leaves the address bar, the pending session keeps it.
  const inviteKnown = Boolean(joinRoomId) || savedPlayerAtStart?.pendingJoin === true;
  return (
    <main className="player-page join-page">
      <BackLink label={t('backToLibrary')} disabled={playerBusy} onClick={() => {
        clearRoomAccessFromUrl();
        if (savedPlayerAtStart && !savedPlayerAtStart.token) { clearPlayerSession(savedPlayerAtStart.roomId); setSavedPlayerAtStart(null); }
        setJoinError(null);
        setScreen('library');
      }} />
      <div className="join-card panel">
        <span className="player-illustration" aria-hidden="true"><Icon name="sparkle" size="1em" /></span>
        <header className="join-head">
          <p className="eyebrow">{t('invited')}</p>
          <h1>{t('joinTitle')}</h1>
          <p className="lede">{t('joinSubtitle')}</p>
        </header>
        {(joinInfo.title || joinInfo.teamMode !== undefined) && <div className="join-room-info">
          {joinInfo.title && <strong>{joinInfo.title}</strong>}
          {joinInfo.teamMode !== undefined && <span>{t(joinInfo.teamMode ? 'teamMode' : 'soloMode')}</span>}
        </div>}
        {savedPlayerAtStart?.token && (!joinRoomId || savedPlayerAtStart.roomId === joinRoomId) && <div className="resume-banner player-resume">
            <div><strong>{t('savedGame')}</strong><small>{snapshot && 'self' in snapshot ? snapshot.quiz.title : savedPlayerAtStart.playerSnapshot?.quiz.title ?? t('reconnectRoomHint')}</small></div>
            <button className="button button-primary" disabled={playerBusy} onClick={() => { reconnectAttemptsRef.current = 0; void connectPlayer(); }}>{playerBusy ? t('reconnecting') : t('resumeGame')}</button>
            <button className="text-button danger" onClick={() => leaveRoom('library')}>{t('leave')}</button>
        </div>}
        {playerError && !(joinError && joinErrorMessage === playerErrorMessage) && <div className="inline-alert" role="alert">{playerErrorMessage}</div>}
        <form onSubmit={submitJoin}>
          {showRoomCodeInput || !inviteKnown
            ? <label>{t('roomCodeOrLink')}<input autoCapitalize="off" autoComplete="url" spellCheck={false} value={roomCodeInput}
                onChange={(event) => { setRoomCodeInput(event.target.value); setJoinError(null); }} placeholder={t('roomCodePlaceholder')} />
                <small className="small-note">{t('roomCodeHelp')}</small>
              </label>
            : <div className="invite-link-note"><span>{t('inviteLinkReady')}</span><button type="button" className="text-button" onClick={() => setShowRoomCodeInput(true)}>{t('enterRoomCode')}</button></div>}
          <label>{t('yourName')}<input autoComplete="nickname" autoFocus maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder={t('nicknamePlaceholder')} />
            <small className="small-note nickname-counter">{nickname.length} / 20</small></label>
          {joinTeams.length > 0 && <>
            <div className="field-group"><span id="join-team-label">{t('chooseTeam')}</span><Select labelledBy="join-team-label" required placeholder={t('chooseTeam')} value={selectedTeamId} onChange={setSelectedTeamId}
              options={joinTeams.map((team) => { const count = joinTeamCounts[team.id] ?? 0; return { value: team.id, label: `${teamLabel(team, locale)} (${count})`, disabled: count > minimumTeamSize }; })} /></div>
            <small className="small-note">{t('chooseTeamPrompt')}</small>
          </>}
          {joinTeams.length === 0 && joinInfo.teamMode === true && <small className="small-note">{t('teamPickNext')}</small>}
          {joinError && <p className="form-error" role="alert">{joinErrorMessage}</p>}
          {hasConnectionHelp(joinError) && <ConnectionHelp locale={locale} label={t('connectionHelpLink')} />}
          <button className="button button-primary button-wide" disabled={playerBusy || (joinTeams.length > 0 && !selectedTeamId) || (!joinRoomId && !readSavedPlayer() && !roomCodeInput.trim())}>{playerBusy ? <><span className="spinner" /> {joinPending ? t('joinAwaitingApproval') : t('joining')}</> : <>{t('joinRoom')} <Icon name="arrowForward" /></>}</button>
        </form>
        <p className="small-note">{t('noSignup')}</p>
      </div>
    </main>
  );
}
