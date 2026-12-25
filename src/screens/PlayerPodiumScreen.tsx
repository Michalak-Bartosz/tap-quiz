import { ReactionBar } from '../components/ReactionBar';
import { Icon } from '../ui/Icon';
import { nobodyScored } from '../game/standings';
import { localizeError } from '../i18n';
import { Podium } from '../components/Podium';
import { type PlayerRoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';

export function PlayerPodiumScreen({ app, snapshot }: { app: AppModel; snapshot: PlayerRoomSnapshot }) {
  const { leaveRoom, locale, orderedPlayers, player, playerToken, sendReaction, t } = app;
  // The Host closing the Room takes the token away; the podium itself stays.
  const roomClosed = !playerToken;
  return (
    <main className="player-page player-podium">
      <div className="player-topline"><span className="brand-mark small">T</span></div>
      <div className="player-podium-intro"><span className="trophy"><Icon name="trophy" size="1em" /></span><p className="eyebrow">{t('finalPodium')}</p><h1>{t('podiumHeadline')}</h1><p>{snapshot.quiz.title}</p></div>
      <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
        totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} selfId={snapshot.self.id} selfTeamId={snapshot.self.teamId} />
      <div className="player-self-score"><span>{t('yourFinalScore')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong>{!snapshot.teamMode && player?.rank !== undefined && <small>{nobodyScored(snapshot.players) ? t('youFinishedTiedAll') : t('youFinished', { rank: player.rank, total: snapshot.players.length })}</small>}</div>
      {snapshot.reactionsOpen && app.playerConnectionState === 'connected' && <ReactionBar onReact={sendReaction} t={t} />}
      <p className="small-note" role={roomClosed ? 'status' : undefined}>{roomClosed ? localizeError(locale, { kind: 'protocol', code: 'HOST_ENDED_EARLY' }) : t('podiumStayHint')}</p>
      <button className="button button-quiet button-wide" onClick={() => leaveRoom('join')}>{t('backToJoin')}</button>
    </main>
  );
}
