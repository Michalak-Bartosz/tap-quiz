import { teamLabel } from '../i18n/teamNames';
import { Icon } from '../ui/Icon';
import { PlayerConnectionBanner } from '../components/PlayerConnectionBanner';
import { AnswerOption } from '../components/AnswerOption';
import { type PlayerRoomSnapshot, type PublicQuestion } from '../domain';
import { OrderingAnswer } from '../components/OrderingAnswer';
import { useCountdownSound } from '../audio/useCountdownSound';
import { SliderAnswer, TextAnswer } from '../components/FreeAnswerInputs';
import { sliderValueAt } from '../quiz/questionTypes';
import type { AppModel } from '../app/useAppModel';
import { Lives, livesTotal } from '../components/Lives';
import { BuzzerAnswering } from '../components/BuzzerAnswering';
import { GetReady, useGetReadySeconds } from '../components/GetReady';
import { playSound } from '../audio/sfx';
import { answerLockKey } from '../player/answerLock';
import { useEffect } from 'react';

/** How the question is answered decides the screen; each is its own component so their hooks never mix. */
export function AnsweringScreen(props: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { snapshot, app, currentQuestion } = props;
  const readySeconds = useGetReadySeconds(snapshot, () => app.clockOffsetRef.current);
  useEffect(() => { if (readySeconds > 0) playSound('tick'); }, [readySeconds]);
  if (readySeconds > 0) {
    return (
      <main className="player-page answering-page" data-get-ready-page>
        <PlayerConnectionBanner app={app} />
        <GetReady seconds={readySeconds} title={app.t('getReadyTitle')} caption={app.t('getReadyQuestion', { number: snapshot.questionIndex + 1, total: snapshot.quiz.questions.length })} />
      </main>
    );
  }
  if (currentQuestion.delivery === 'buzzer') return <BuzzerAnswering {...props} />;
  // Single delivery: one picked Player answers, the others watch; so does a Player who is out of lives.
  const outOfLives = snapshot.self.lives === 0;
  if (outOfLives || (currentQuestion.delivery === 'single' && snapshot.single && snapshot.single.targetId !== snapshot.self.id)) {
    return (
      <main className="player-page answering-page single-waiting" data-single="waiting">
        <PlayerConnectionBanner app={app} />
        <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
        <h1 className="player-question-text">{currentQuestion.text}</h1>
        <div className="answer-status" role="status"><Icon name="person" size="1.2em" /> {snapshot.single ? app.t('singleWaiting', { name: snapshot.single.targetNickname }) : app.t('outOfGame')}</div>
        {outOfLives && snapshot.single && <p className="judge-note">{app.t('outOfGame')}</p>}
        <div className="player-score-line"><span>{snapshot.self.nickname}</span><Lives lives={snapshot.self.lives} total={livesTotal(snapshot.players, snapshot.self.lives)} label={app.t('livesLeft', { count: snapshot.self.lives ?? 0 })} /></div>
      </main>
    );
  }
  return <ClassicAnswering {...props} />;
}

function ClassicAnswering({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, hapticsEnabled, locale, player, selectedOption, selectedText, submitAnswer, t } = app;
  const isOrdering = currentQuestion.kind === 'ORDERING';
  const isTrueFalse = currentQuestion.kind === 'TRUE_FALSE';
  const slider = currentQuestion.kind === 'SLIDER' ? currentQuestion.slider : undefined;
  const isText = currentQuestion.kind === 'TEXT';
  const answerFrozen = snapshot.answerLocked === true && selectedOption !== null;
  const paused = snapshot.pausedAt !== undefined;
  const lockKey = answerLockKey(app.playerConnectionState);
  const locked = lockKey !== null || snapshot.clipPending || paused || answerFrozen || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive);
  // Vibration follows the Haptics setting and stops once this Player has answered (nothing left to hurry for).
  const answered = selectedOption !== null || selectedText !== '';
  useCountdownSound(countdown, snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending && !paused, { haptics: hapticsEnabled && !answered });
  return (
    <main className="player-page answering-page" data-offline={lockKey !== null || undefined}>
      <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span role="timer" aria-label={`${countdown}s`} className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : ''}`}>{snapshot.endsAt === undefined ? (snapshot.audioClipActive ? <Icon name="musicNote" /> : '…') : `${countdown}s`}</span></div>
      <PlayerConnectionBanner app={app} lockShown />
      <div className="player-progress"><span className={countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : undefined} style={{ width: `${Math.max(0, Math.min(100, countdown / currentQuestion.timeLimit * 100))}%` }} /></div>
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <div className="answer-status" role="status">{lockKey ? t(lockKey) : paused ? t('questionPaused') : currentQuestion.delivery === 'single' ? app.t('singleYourTurn') : snapshot.clipPending ? t(currentQuestion.youtubeMode === 'video' ? 'watchClip' : 'listenClip') : selectedOption === null ? (isOrdering ? t('tapInOrder') : slider ? t('tapSlider') : isText ? t('typeAnswer') : t('tapAnswer')) : `${isOrdering ? '' : slider ? `${sliderValueAt(slider, selectedOption)} · ` : isText ? `${selectedText} · ` : `${String.fromCharCode(65 + selectedOption)} · `}${t(answerFrozen ? 'answerSentLocked' : 'answerSent')}`}{!lockKey && answerFrozen && ` · ${t('answerLockedNote')}`}</div>
      {slider ? (
        <SliderAnswer key={currentQuestion.id} slider={slider} sentIndex={selectedOption} locked={locked} onSubmit={(index) => submitAnswer(index)} t={t} />
      ) : isText ? (
        <TextAnswer key={currentQuestion.id} sentText={selectedOption === null ? null : selectedText} locked={locked} secondsLeft={snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending ? countdown : null} onSubmit={(text) => submitAnswer(0, text)} t={t} />
      ) : isOrdering ? (
        <OrderingAnswer key={currentQuestion.id} options={currentQuestion.options} sentCode={selectedOption} locked={locked} onSubmit={(code) => submitAnswer(code)} t={t} />
      ) : (
      <div className={`answer-board ${isTrueFalse ? 'is-true-false' : ''}`}>
        {currentQuestion.options.map((option, index) => (
          <AnswerOption key={index} index={index} text={option} disabled={locked} state={selectedOption === null ? undefined : selectedOption === index ? 'selected' : 'dim'} aria-pressed={selectedOption === index} onClick={() => submitAnswer(index)} />
        ))}
      </div>
      )}
      <div className="player-score-line"><span>{player?.nickname}{player?.teamId ? ` · ${teamLabel(snapshot.teams.find((team) => team.id === player.teamId), locale)}` : ''}</span><Lives lives={snapshot.self.lives} total={livesTotal(snapshot.players, snapshot.self.lives)} label={t('livesLeft', { count: snapshot.self.lives ?? 0 })} /><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
    </main>
  );
}
