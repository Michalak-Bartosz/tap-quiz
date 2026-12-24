import { teamLabel } from '../i18n/teamNames';
import { formatNumberText } from '../i18n/format';
import { PlayerConnectionBanner } from '../components/PlayerConnectionBanner';
import { AnswerOption } from '../components/AnswerOption';
import { type PlayerRoomSnapshot, type PublicQuestion } from '../domain';
import { OrderingAnswer } from '../components/OrderingAnswer';
import { useCountdownSound } from '../audio/useCountdownSound';
import { SliderAnswer, TextAnswer } from '../components/FreeAnswerInputs';
import { decodeChoices, sliderValueAt } from '../quiz/questionTypes';
import { MultiAnswer } from '../components/MultiAnswer';
import type { AppModel } from '../app/useAppModel';
import { Lives, livesTotal } from '../components/Lives';
import { BuzzerAnswering } from '../components/BuzzerAnswering';
import { PlayerTopline } from '../components/PlayerTopline';
import { WatchingScreen } from './WatchingScreen';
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
        <GetReady heading="h1" seconds={readySeconds} title={app.t('getReadyTitle')} caption={app.t('getReadyQuestion', { number: snapshot.questionIndex + 1, total: snapshot.quiz.questions.length })} />
        {snapshot.pausedAt !== undefined && <p className="answer-status" role="status">{app.t('questionPaused')}</p>}
      </main>
    );
  }
  // Somebody else was asked, or this Player is out of lives: they watch, whatever the way of answering.
  const someoneElseAsked = currentQuestion.delivery === 'single' && snapshot.single !== undefined && snapshot.single.targetId !== snapshot.self.id;
  if (snapshot.self.lives === 0 || someoneElseAsked) return <WatchingScreen {...props} />;
  if (currentQuestion.delivery === 'buzzer') return <BuzzerAnswering {...props} />;
  return <ClassicAnswering {...props} />;
}

function ClassicAnswering({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, hapticsEnabled, locale, player, selectedOption, selectedText, submitAnswer, t } = app;
  const isOrdering = currentQuestion.kind === 'ORDERING';
  const isTrueFalse = currentQuestion.kind === 'TRUE_FALSE';
  const isMulti = currentQuestion.kind === 'MULTI';
  const slider = currentQuestion.kind === 'SLIDER' ? currentQuestion.slider : undefined;
  const isText = currentQuestion.kind === 'TEXT';
  const answerFrozen = snapshot.answerLocked === true && selectedOption !== null;
  const paused = snapshot.pausedAt !== undefined;
  const lockKey = answerLockKey(app.playerConnectionState);
  const locked = lockKey !== null || snapshot.clipPending || paused || answerFrozen || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive);
  // Vibration follows the Haptics setting and stops once this Player has answered (nothing left to hurry for).
  const answered = selectedOption !== null || selectedText !== '';
  useCountdownSound(countdown, snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending && !paused, { haptics: hapticsEnabled && !answered });
  // As the Host's ring: full while the clock has not started (a clip still to play), then draining out of the same total.
  const barPercent = snapshot.endsAt === undefined ? 100 : Math.max(0, Math.min(100, countdown / (snapshot.currentQuestion?.clockSeconds ?? currentQuestion.timeLimit) * 100));
  return (
    <main className="player-page answering-page" data-offline={lockKey !== null || undefined}>
      <PlayerTopline snapshot={snapshot} countdown={countdown} />
      <PlayerConnectionBanner app={app} lockShown />
      <div className="player-progress"><span className={countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : undefined} style={{ width: `${barPercent}%` }} /></div>
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <div className="answer-status" role="status">{lockKey ? t(lockKey) : paused ? t('questionPaused') : currentQuestion.delivery === 'single' && selectedOption === null && !snapshot.clipPending ? app.t('singleYourTurn') : snapshot.clipPending ? t(currentQuestion.youtubeMode === 'video' ? 'watchClip' : 'listenClip') : selectedOption === null ? (isOrdering ? t('tapInOrder') : slider ? t(slider.closeness ? 'tapSliderClose' : 'tapSlider') : isText ? t('typeAnswer') : isMulti ? t('tapAllCorrect') : t('tapAnswer')) : `${isOrdering ? '' : slider ? `${formatNumberText(sliderValueAt(slider, selectedOption), locale)} · ` : isText ? `${selectedText} · ` : `${(isMulti ? decodeChoices(selectedOption) : [selectedOption]).map((index) => String.fromCharCode(65 + index)).join(', ')} · `}${t(answerFrozen ? 'answerSentLocked' : 'answerSent')}`}{!lockKey && answerFrozen && ` · ${t('answerLockedNote')}`}</div>
      {slider ? (
        <SliderAnswer key={currentQuestion.id} slider={slider} sentIndex={selectedOption} locked={locked} onSubmit={(index) => submitAnswer(index)} locale={locale} t={t} />
      ) : isText ? (
        <TextAnswer key={currentQuestion.id} sentText={selectedOption === null ? null : selectedText} locked={locked} secondsLeft={snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending ? countdown : null} onSubmit={(text) => submitAnswer(0, text)} t={t} />
      ) : isMulti ? (
        <MultiAnswer key={currentQuestion.id} options={currentQuestion.options} sentCode={selectedOption} locked={locked} secondsLeft={snapshot.endsAt !== undefined && !snapshot.audioClipActive && !snapshot.clipPending ? countdown : null} onSubmit={(code) => submitAnswer(code)} t={t} />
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
