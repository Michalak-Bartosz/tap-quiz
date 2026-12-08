import { formatPlayerCount } from '../i18n';
import { TeamSelector } from '../components/TeamSelector';
import { type PlayerRoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function PlayerLobbyScreen({ app, snapshot }: { app: AppModel; snapshot: PlayerRoomSnapshot }) {
  const { changePlayerTeam, connectedPlayersCount, isPeerRateLimited, joinErrorMessage, leaveRoom, locale, player, playerConnectionState, playerConnectionStatusKey, playerTeam, retryPlayerConnectionManually, t, teamChangeBusy, teamChangeError, teamChangeErrorMessage } = app;
  return (
    <main className="player-page player-waiting">
      <div className="player-topline">
        <span>{t('roomLobbyTitle')}</span>
        <span className="player-connection-status" data-status={playerConnectionState} role="status"
          aria-label={t(playerConnectionStatusKey)} title={t(playerConnectionStatusKey)}>
          <Icon name={playerConnectionState === 'connected' ? 'wifi' : playerConnectionState === 'disconnected' ? 'wifiOff' : 'refresh'} size="1.1em" className={playerConnectionState === 'connected' ? undefined : playerConnectionState === 'disconnected' ? undefined : 'spin'} /> {t(playerConnectionStatusKey)}
        </span>
      </div>
      <div className="waiting-content">
        <div className="waiting-spark">✳</div>
        <p className="eyebrow">{t('youreIn')}, {player?.nickname}</p>
        <h1>{t('keepEyes')}</h1>
        <p>{t('hostStarts')}</p>
        {playerConnectionState !== 'disconnected' && <div className="waiting-dots"><i /><i /><i /></div>}
        {playerConnectionState === 'disconnected' && (
          <div className="connection-recovery">
            {joinErrorMessage && <p role="alert">{joinErrorMessage}</p>}
            <button className="button button-primary" disabled={isPeerRateLimited} onClick={retryPlayerConnectionManually}><Icon name="refresh" /> {t('retryRoomConnection')}</button>
          </div>
        )}
        <div className="waiting-score"><span>{t('playersInRoom')}</span><strong>{formatPlayerCount(connectedPlayersCount, locale)}</strong></div>
        {snapshot.teamMode && playerTeam && (
          <div className="player-team-change">
            <p>{t('changeTeamHint')}</p>
            <TeamSelector teams={snapshot.teams} value={playerTeam.id} label={t('chooseTeam')}
              disabled={teamChangeBusy} onChange={changePlayerTeam} />
            {teamChangeError && <p className="player-team-error" role="alert">{teamChangeErrorMessage}</p>}
          </div>
        )}
        <div className="waiting-actions">
          <button className="button button-quiet" onClick={leaveRoom}><Icon name="logout" /> {t('leaveRoom')}</button>
        </div>
      </div>
    </main>
  );
}
