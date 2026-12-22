import { ReactionBar } from '../components/ReactionBar';
import { Icon } from '../ui/Icon';
import { nobodyScored } from '../game/standings';
import { Podium } from '../components/Podium';
import { type PlayerRoomSnapshot } from '../domain';
import type { AppModel } from '../app/useAppModel';

export function PlayerPodiumScreen({ app, snapshot }: { app: AppModel; snapshot: PlayerRoomSnapshot }) {
  const { leaveRoom, locale, orderedPlayers, player, sendReaction, t } = app;
  return (
    <main className="player-page player-podium">
      <div className="player-topline"><span className="brand-mark small">T</span><button className="text-button danger" onClick={() => leaveRoom('join')}>{t('backToJoin')}</button></div>
      <div className="player-podium-intro"><span className="trophy"><Icon name="trophy" size="1em" /></span><p className="eyebrow">{t('finalPodium')}</p><h1>{t('podiumHeadline')}</h1><p>{snapshot.quiz.title}</p></div>
      <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
        totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} selfId={snapshot.self.id} selfTeamId={snapshot.self.teamId} />
      <div className="player-self-score"><span>{t('yourFinalScore')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong>{!snapshot.teamMode && player?.rank !== undefined && <small>{nobodyScored(snapshot.players) ? t('youFinishedTiedAll') : t('youFinished', { rank: player.rank, total: snapshot.players.length })}</small>}</div>
      {snapshot.reactionsOpen && <ReactionBar onReact={sendReaction} t={t} />}
      <button className="button button-primary button-wide" onClick={() => leaveRoom('join')}>{t('backToJoin')}</button>
    </main>
  );
}
