import { nicknameInitial } from '../game/nicknameFilter';
import { formatPlayerCount } from '../i18n';
import { TeamSelector } from '../components/TeamSelector';
import { type PlayerRoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { LeaveRoomButton } from '../components/LeaveRoomButton';
import { ReactionBar } from '../components/ReactionBar';
import { Icon } from '../ui/Icon';
import { ConnectionHelp } from '../components/ConnectionHelp';
import { hasConnectionHelp } from '../net/connectionHelp';
import { useErrorToast } from '../ui/notify';

export function PlayerLobbyScreen({ app, snapshot }: { app: AppModel; snapshot: PlayerRoomSnapshot }) {
  const { changePlayerTeam, connectedPlayersCount, joinError, joinErrorMessage, locale, player, playerConnectionState, playerConnectionStatusKey, playerTeam, retryPlayerConnectionManually, sendReaction, t, teamChangeBusy, teamChangeError, teamChangeErrorMessage } = app;
  const replaced = playerConnectionState === 'replaced';
  const lost = replaced || playerConnectionState === 'disconnected';
  useErrorToast('team-change-error', teamChangeError ? teamChangeErrorMessage : null);
  return (
    <main className="player-page player-waiting">
      <div className="player-topline">
        <span>{t('roomLobbyTitle')}</span>
        <span className="player-connection-status" data-status={playerConnectionState} role="status"
          aria-label={t(playerConnectionStatusKey)} title={t(playerConnectionStatusKey)}>
          <Icon name={playerConnectionState === 'connected' ? 'wifi' : lost ? 'wifiOff' : 'refresh'} size="1.1em" className={playerConnectionState === 'connected' || lost ? undefined : 'spin'} /> {t(playerConnectionStatusKey)}
        </span>
      </div>
      <div className="waiting-content">
        <div className="waiting-group">
          <div className={`waiting-spark waiting-avatar avatar avatar-${Math.max(0, snapshot.players.findIndex((person) => person.id === player?.id)) % 5}`} aria-hidden="true">{nicknameInitial(player?.nickname ?? '?')}</div>
          <p className="eyebrow">{t('youreIn')}, {player?.nickname}</p>
          <h1>{t('keepEyes')}</h1>
          <p>{t('hostStarts')}</p>
          {!lost && <div className="waiting-dots"><i /><i /><i /></div>}
        </div>
        <div className="waiting-group">
          {lost && (
            <div className="connection-recovery">
              {joinErrorMessage && <p role="alert">{joinErrorMessage}</p>}
              {hasConnectionHelp(joinError) && <ConnectionHelp locale={locale} label={t('connectionHelpLink')} />}
              <button className="button button-primary" onClick={retryPlayerConnectionManually}><Icon name="refresh" /> {t(replaced ? 'playInThisTab' : 'retryRoomConnection')}</button>
            </div>
          )}
          <div className="waiting-score"><span>{t('playersInRoom')}</span><strong>{formatPlayerCount(connectedPlayersCount, locale)}</strong></div>
          {snapshot.teamMode && playerTeam && (
            <div className="player-team-change">
              <p>{t('changeTeamHint')}</p>
              <TeamSelector locale={locale} teams={snapshot.teams} value={playerTeam.id} label={t('chooseTeam')}
                disabled={teamChangeBusy || playerConnectionState !== 'connected'} onChange={changePlayerTeam} />
            </div>
          )}
          {snapshot.reactionsOpen && playerConnectionState === 'connected' && <ReactionBar onReact={sendReaction} t={t} />}
          <div className="waiting-actions">
            <LeaveRoomButton app={app} className="button button-quiet" icon />
          </div>
        </div>
      </div>
    </main>
  );
}
