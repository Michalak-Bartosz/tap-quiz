import { Lives, livesTotal } from '../components/Lives';
import { PlayerConnectionBanner } from '../components/PlayerConnectionBanner';
import { PlayerTopline } from '../components/PlayerTopline';
import type { PlayerRoomSnapshot, PublicQuestion } from '../domain';
import type { AppModel } from '../app/useAppModel';
import { nicknameInitial } from '../game/nicknameFilter';
import { Icon } from '../ui/Icon';
import { TeamMark } from '../components/TeamMark';

/** The phone of somebody who only watches this question: another Player was asked, or they are out of lives. */
export function WatchingScreen({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, locale, player, t } = app;
  const asked = snapshot.single?.targetNickname;
  const outOfLives = snapshot.self.lives === 0;
  const askedTeam = snapshot.players.find((person) => person.id === snapshot.single?.targetId)?.teamId;
  return (
    <main className="player-page answering-page single-waiting" data-single="waiting">
      <PlayerTopline snapshot={snapshot} countdown={countdown} />
      <PlayerConnectionBanner app={app} />
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <section className="watching-card" role="status">
        <span className="watching-avatar" aria-hidden="true">{asked ? nicknameInitial(asked) : <Icon name="heart" size="1em" />}</span>
        <strong>{asked ? t('singleWaiting', { name: asked }) : t('outOfGame')}</strong>
        {asked && snapshot.teamMode && <TeamMark teams={snapshot.teams} teamId={askedTeam} locale={locale} />}
        <span>{snapshot.pausedAt !== undefined ? t('questionPaused') : asked && outOfLives ? t('outOfGame') : t('watchMainScreen')}</span>
      </section>
      <div className="player-score-line">
        <span>{snapshot.self.nickname}</span>
        <Lives lives={snapshot.self.lives} total={livesTotal(snapshot.players, snapshot.self.lives)} label={t('livesLeft', { count: snapshot.self.lives ?? 0 })} />
        <strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong>
      </div>
    </main>
  );
}
