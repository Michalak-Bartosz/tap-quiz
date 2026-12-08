import { readSavedPlayer } from '../app/storage';
import { clearRoomAccessFromUrl } from '../app/roomUrl';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function JoinScreen({ app }: { app: AppModel }) {
  const { connectPlayer, isPeerRateLimited, joinError, joinErrorMessage, joinInfo, joinRoomId, joinTeamCounts, joinTeams, leaveRoom, minimumTeamSize, nickname, playerBusy, playerError, playerErrorMessage, reconnectAttemptsRef, roomCodeInput, savedPlayerAtStart, selectedTeamId, setJoinError, setNickname, setRoomCodeInput, setScreen, setSelectedTeamId, setShowRoomCodeInput, showRoomCodeInput, snapshot, submitJoin, t } = app;
  return (
    <main className="player-page join-page">
      <button className="back-link join-back-link" disabled={playerBusy} onClick={() => {
        clearRoomAccessFromUrl();
        setJoinError(null);
        setScreen('library');
      }}><Icon name="arrowBack" /> {t('backToLibraryArrow')}</button>
      <div className="join-card panel">
        <span className="player-illustration">✳</span>
        <p className="eyebrow">{t('invited')}</p>
        <h1>{t('joinTitle')}</h1>
        <p className="lede">{t('joinSubtitle')}</p>
        {(joinInfo.title || joinInfo.teamMode !== undefined) && <div className="join-room-info">
          {joinInfo.title && <strong>{joinInfo.title}</strong>}
          {joinInfo.teamMode !== undefined && <span>{t(joinInfo.teamMode ? 'teamMode' : 'soloMode')}</span>}
        </div>}
        {savedPlayerAtStart?.token && (!joinRoomId || savedPlayerAtStart.roomId === joinRoomId) && <div className="resume-banner player-resume">
            <div><strong>{t('savedGame')}</strong><small>{snapshot && 'self' in snapshot ? snapshot.quiz.title : savedPlayerAtStart.playerSnapshot?.quiz.title ?? t('reconnectRoomHint')}</small></div>
            <button className="button button-primary" disabled={playerBusy || isPeerRateLimited} onClick={() => { reconnectAttemptsRef.current = 0; void connectPlayer(); }}>{playerBusy ? t('reconnecting') : t('resumeGame')}</button>
            <button className="text-button danger" onClick={leaveRoom}>{t('leave')}</button>
        </div>}
        {playerError && <div className="inline-alert">{playerErrorMessage}</div>}
        <form onSubmit={submitJoin}>
          {showRoomCodeInput
            ? <label>{t('roomCodeOrLink')}<input autoCapitalize="off" autoComplete="url" spellCheck={false} value={roomCodeInput}
                onChange={(event) => { setRoomCodeInput(event.target.value); setJoinError(null); }} placeholder={t('roomCodePlaceholder')} />
                <small className="small-note">{t('roomCodeHelp')}</small>
              </label>
            : <div className="invite-link-note"><span>{t('inviteLinkReady')}</span><button type="button" className="text-button" onClick={() => setShowRoomCodeInput(true)}>{t('enterRoomCode')}</button></div>}
          <label>{t('yourName')}<input autoComplete="nickname" autoFocus maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder={t('nicknamePlaceholder')} />
            <small className="small-note nickname-counter">{nickname.length} / 20</small></label>
          {joinTeams.length > 0 && <>
            <label>{t('chooseTeam')}<select required value={selectedTeamId} onChange={(event) => setSelectedTeamId(event.target.value)}>
              <option value="" disabled>{t('chooseTeam')}</option>
              {joinTeams.map((team) => {
                const count = joinTeamCounts[team.id] ?? 0;
                return <option key={team.id} value={team.id} disabled={count > minimumTeamSize}>{team.name} ({count})</option>;
              })}
            </select></label>
            <small className="small-note">{t('chooseTeamPrompt')}</small>
          </>}
          {joinError && <p className="form-error" role="alert">{joinErrorMessage}</p>}
          <button className="button button-primary button-wide" disabled={playerBusy || isPeerRateLimited || (joinTeams.length > 0 && !selectedTeamId) || (!joinRoomId && !readSavedPlayer() && !roomCodeInput.trim())}>{playerBusy ? <><span className="spinner" /> {t('joining')}</> : <>{t('joinRoom')} <Icon name="arrowForward" /></>}</button>
        </form>
        <p className="small-note">{t('noSignup')}</p>
      </div>
    </main>
  );
}
